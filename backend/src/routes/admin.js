// backend/src/routes/admin.js
// Rute dedicate exclusiv panoului de administrare RentCam
// Protejate cu middleware de autentificare JWT + verificare rol === 'admin'
const express = require('express');
const router = express.Router();
const multer = require('multer');
const pool = require('../db');
const { verificaToken } = require('../middleware/auth');
const { uploadImageWithThumbnail } = require('../services/s3Storage');
const { obtineReputatiiPentruUtilizatori, calculeazaReputatieClient } = require('../services/reputatieService');

// Configurare Multer în memorie cu limită de 5 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB
  }
});

// Middleware strict pentru rol admin
function verificaRolAdmin(req, res, next) {
  if (req.utilizator && req.utilizator.rol === 'admin') {
    return next();
  }
  return res.status(403).json({
    mesaj: 'Acces interzis. Această secțiune este rezervată exclusiv administratorilor.'
  });
}

// Aplică verificarea de token și rol de admin pe toate rutele din acest router
router.use(verificaToken, verificaRolAdmin);

// ==========================================
// 0. UPLOAD IMAGINI ÎN S3 CU GENERARE THUMBNAIL
// ==========================================

// POST /api/admin/upload-imagine — Upload imagine în memorie, procesare Magic Bytes + Sharp, salvare în S3
router.post('/upload-imagine', upload.single('imagine'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ mesaj: 'Niciun fișier nu a fost trimis pentru încărcare.' });
    }

    const { buffer, originalname, mimetype } = req.file;
    const folder = req.body.folder || 'echipamente';

    const rezultat = await uploadImageWithThumbnail({
      buffer,
      originalname,
      mimetype,
      folder
    });

    return res.status(200).json({
      mesaj: 'Imaginea și thumbnail-ul au fost încărcate cu succes în Object Storage S3.',
      ...rezultat
    });
  } catch (err) {
    console.error('Eroare la încărcarea imaginii în S3:', err.message);
    return res.status(400).json({
      mesaj: err.message || 'Eroare la procesarea și încărcarea imaginii.'
    });
  }
});

// ==========================================
// 1. GESTIUNE ECHIPAMENTE & CATEGORII
// ==========================================

// POST /api/admin/echipamente — Adăugare echipament nou
router.post('/echipamente', async (req, res) => {
  try {
    const {
      nume,
      cod_produs,
      cod_echipament,
      brand,
      marca,
      categorie,
      categorie_id,
      descriere,
      pret_pe_zi,
      pret_1_zi,
      pret_weekend,
      pret_7_zile,
      garantie,
      stoc_total,
      imagine_url
    } = req.body;

    const codFinal = (cod_produs || cod_echipament || '').trim();
    const numeFinal = (nume || '').trim();
    const brandFinal = (brand || marca || '').trim();
    const descriereFinal = descriere !== undefined ? String(descriere).trim() : '';
    const imgFinal = imagine_url ? String(imagine_url).trim() : null;

    // Respinge orice imagine_url care începe cu data: (base64) conform cerinței stricte
    if (imgFinal && imgFinal.startsWith('data:')) {
      return res.status(400).json({
        mesaj: 'Imaginile base64 (data:) sunt strict interzise în baza de date. Te rugăm să încarci imaginea prin Object Storage S3.'
      });
    }

    // Categorie: poate veni ca text sau se poate rezolva din categorie_id
    let categorieFinal = (categorie || '').trim();
    if (!categorieFinal && categorie_id) {
      const [catRows] = await pool.query('SELECT nume FROM categorii WHERE id = ?', [categorie_id]);
      if (catRows.length > 0) {
        categorieFinal = catRows[0].nume;
      }
    }

    const pret1ZiNum = Number(pret_pe_zi !== undefined ? pret_pe_zi : pret_1_zi);
    const garantieNum = Number(garantie);
    const stocTotalNum = Number(stoc_total);

    // Validări câmpuri obligatorii
    if (!numeFinal) {
      return res.status(400).json({ mesaj: 'Numele echipamentului este obligatoriu.' });
    }
    if (!codFinal) {
      return res.status(400).json({ mesaj: 'Codul produsului (cod echipament) este obligatoriu.' });
    }
    if (!brandFinal) {
      return res.status(400).json({ mesaj: 'Brandul/marca echipamentului este obligatoriu.' });
    }
    if (!categorieFinal) {
      return res.status(400).json({ mesaj: 'Categoria echipamentului este obligatorie.' });
    }
    if (isNaN(pret1ZiNum) || pret1ZiNum < 0) {
      return res.status(400).json({ mesaj: 'Prețul pe zi trebuie să fie un număr pozitiv sau zero.' });
    }
    if (isNaN(garantieNum) || garantieNum < 0) {
      return res.status(400).json({ mesaj: 'Garanția trebuie să fie un număr pozitiv sau zero.' });
    }
    if (isNaN(stocTotalNum) || stocTotalNum < 1 || !Number.isInteger(stocTotalNum)) {
      return res.status(400).json({ mesaj: 'Stocul total trebuie să fie un număr întreg de cel puțin 1.' });
    }

    // Calcul prețuri derivate pentru weekend și 7 zile dacă nu sunt furnizate explicit
    const pretWeekendNum = pret_weekend !== undefined ? Number(pret_weekend) : Math.round(pret1ZiNum * 1.6);
    const pret7ZileNum = pret_7_zile !== undefined ? Number(pret_7_zile) : Math.round(pret1ZiNum * 4.5);

    // Verificare unicitate cod
    const [existent] = await pool.query('SELECT id FROM echipamente WHERE cod_echipament = ?', [codFinal]);
    if (existent.length > 0) {
      return res.status(400).json({ mesaj: `Codul de produs '${codFinal}' există deja în baza de date.` });
    }

    // stoc_disponibil inițial = stoc_total, status inițial = 'disponibil'
    const stocDisponibilNum = stocTotalNum;
    const statusInitial = 'disponibil';

    const [insertResult] = await pool.query(
      `INSERT INTO echipamente (
        cod_echipament, nume, categorie, marca, descriere, imagine_url,
        pret_1_zi, pret_weekend, pret_7_zile, garantie,
        stoc_total, stoc_disponibil, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codFinal, numeFinal, categorieFinal, brandFinal, descriereFinal, imgFinal,
        pret1ZiNum, pretWeekendNum, pret7ZileNum, garantieNum,
        stocTotalNum, stocDisponibilNum, statusInitial
      ]
    );

    const nouId = insertResult.insertId;
    const [creat] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [nouId]);

    return res.status(201).json({
      mesaj: 'Echipamentul a fost adăugat cu succes în catalog.',
      echipament: creat[0]
    });
  } catch (err) {
    console.error('Eroare la crearea echipamentului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la crearea echipamentului.' });
  }
});

// PUT /api/admin/echipamente/:id — Actualizare completă echipament
router.put('/echipamente/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nume,
      cod_produs,
      cod_echipament,
      brand,
      marca,
      categorie,
      categorie_id,
      descriere,
      pret_pe_zi,
      pret_1_zi,
      pret_weekend,
      pret_7_zile,
      garantie,
      stoc_total,
      stoc_disponibil,
      imagine_url,
      status
    } = req.body;

    const [gasit] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Echipamentul specificat nu există.' });
    }
    const vechi = gasit[0];

    const codFinal = cod_produs !== undefined || cod_echipament !== undefined
      ? (cod_produs || cod_echipament || '').trim()
      : vechi.cod_echipament;
    const numeFinal = nume !== undefined ? String(nume).trim() : vechi.nume;
    const brandFinal = brand !== undefined || marca !== undefined
      ? (brand || marca || '').trim()
      : vechi.marca;
    const descriereFinal = descriere !== undefined ? String(descriere).trim() : vechi.descriere;
    const imgFinal = imagine_url !== undefined ? (imagine_url ? String(imagine_url).trim() : null) : vechi.imagine_url;

    // Respinge orice imagine_url care începe cu data: (base64) conform cerinței stricte
    if (imgFinal && imgFinal.startsWith('data:')) {
      return res.status(400).json({
        mesaj: 'Imaginile base64 (data:) sunt strict interzise în baza de date. Te rugăm să încarci imaginea prin Object Storage S3.'
      });
    }

    let categorieFinal = categorie !== undefined ? String(categorie).trim() : vechi.categorie;
    if (categorie_id && (!categorie || !categorie.trim())) {
      const [catRows] = await pool.query('SELECT nume FROM categorii WHERE id = ?', [categorie_id]);
      if (catRows.length > 0) {
        categorieFinal = catRows[0].nume;
      }
    }

    const pret1ZiNum = pret_pe_zi !== undefined || pret_1_zi !== undefined
      ? Number(pret_pe_zi !== undefined ? pret_pe_zi : pret_1_zi)
      : Number(vechi.pret_1_zi);
    const pretWeekendNum = pret_weekend !== undefined ? Number(pret_weekend) : Number(vechi.pret_weekend);
    const pret7ZileNum = pret_7_zile !== undefined ? Number(pret_7_zile) : Number(vechi.pret_7_zile);
    const garantieNum = garantie !== undefined ? Number(garantie) : Number(vechi.garantie);

    const stocTotalNum = stoc_total !== undefined ? Number(stoc_total) : Number(vechi.stoc_total);
    let stocDisponibilNum = stoc_disponibil !== undefined ? Number(stoc_disponibil) : Number(vechi.stoc_disponibil);

    if (isNaN(stocTotalNum) || stocTotalNum < 0 || !Number.isInteger(stocTotalNum)) {
      return res.status(400).json({ mesaj: 'Stocul total trebuie să fie un număr întreg >= 0.' });
    }
    if (isNaN(stocDisponibilNum) || stocDisponibilNum < 0 || !Number.isInteger(stocDisponibilNum)) {
      return res.status(400).json({ mesaj: 'Stocul disponibil trebuie să fie un număr întreg >= 0.' });
    }

    // Regula garantării stoc_disponibil <= stoc_total
    if (stocDisponibilNum > stocTotalNum) {
      stocDisponibilNum = stocTotalNum;
    }

    const statusFinal = status || vechi.status;
    const statusuriPermise = ['disponibil', 'mentenanta', 'indisponibil'];
    if (!statusuriPermise.includes(statusFinal)) {
      return res.status(400).json({ mesaj: `Statusul trebuie să fie unul dintre: ${statusuriPermise.join(', ')}.` });
    }

    // Sincronizare automată stoc_disponibil cu statusul operațional
    if (statusFinal !== 'disponibil') {
      stocDisponibilNum = 0;
    } else if (vechi.status !== 'disponibil' && stocDisponibilNum === 0 && stocTotalNum > 0) {
      const [[rezAzi]] = await pool.query(
        `SELECT COALESCE(SUM(ar.cantitate), 0) AS rezervate
         FROM articole_rezervare ar
         JOIN rezervari r ON ar.rezervare_id = r.id
         WHERE ar.echipament_id = ?
           AND r.status IN ('in_asteptare', 'confirmata', 'predata')
           AND r.data_ridicare <= CURDATE()
           AND r.data_predare > CURDATE()`,
        [id]
      );
      stocDisponibilNum = Math.max(0, stocTotalNum - Number(rezAzi.rezervate || 0));
    }

    // Verifică unicitate cod dacă s-a schimbat
    if (codFinal !== vechi.cod_echipament) {
      const [altul] = await pool.query('SELECT id FROM echipamente WHERE cod_echipament = ? AND id != ?', [codFinal, id]);
      if (altul.length > 0) {
        return res.status(400).json({ mesaj: `Codul '${codFinal}' este deja utilizat de un alt echipament.` });
      }
    }

    await pool.query(
      `UPDATE echipamente SET
        cod_echipament = ?,
        nume = ?,
        categorie = ?,
        marca = ?,
        descriere = ?,
        imagine_url = ?,
        pret_1_zi = ?,
        pret_weekend = ?,
        pret_7_zile = ?,
        garantie = ?,
        stoc_total = ?,
        stoc_disponibil = ?,
        status = ?
      WHERE id = ?`,
      [
        codFinal, numeFinal, categorieFinal, brandFinal, descriereFinal, imgFinal,
        pret1ZiNum, pretWeekendNum, pret7ZileNum, garantieNum,
        stocTotalNum, stocDisponibilNum, statusFinal, id
      ]
    );

    const [actualizat] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    return res.json({
      mesaj: 'Echipamentul a fost actualizat cu succes.',
      echipament: actualizat[0]
    });
  } catch (err) {
    console.error('Eroare la actualizarea echipamentului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea echipamentului.' });
  }
});

// PATCH /api/admin/echipamente/:id/status — Schimbare rapidă status operațional + sincronizare stoc_disponibil
router.patch('/echipamente/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const statusuriPermise = ['disponibil', 'mentenanta', 'indisponibil'];
    if (!status || !statusuriPermise.includes(status)) {
      return res.status(400).json({
        mesaj: `Statusul trebuie să fie unul dintre: ${statusuriPermise.join(', ')}.`
      });
    }

    const [gasit] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Echipamentul specificat nu există.' });
    }
    const eq = gasit[0];

    let nouStocDisponibil = Number(eq.stoc_disponibil || 0);
    if (status !== 'disponibil') {
      nouStocDisponibil = 0;
    } else {
      const [[rezAzi]] = await pool.query(
        `SELECT COALESCE(SUM(ar.cantitate), 0) AS rezervate
         FROM articole_rezervare ar
         JOIN rezervari r ON ar.rezervare_id = r.id
         WHERE ar.echipament_id = ?
           AND r.status IN ('in_asteptare', 'confirmata', 'predata')
           AND r.data_ridicare <= CURDATE()
           AND r.data_predare > CURDATE()`,
        [id]
      );
      nouStocDisponibil = Math.max(0, Number(eq.stoc_total || 0) - Number(rezAzi.rezervate || 0));
    }

    await pool.query(
      'UPDATE echipamente SET status = ?, stoc_disponibil = ? WHERE id = ?',
      [status, nouStocDisponibil, id]
    );

    const [actualizat] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    return res.json({
      mesaj: `Statusul echipamentului „${eq.nume}” a fost schimbat la „${status}”.`,
      echipament: actualizat[0]
    });
  } catch (err) {
    console.error('Eroare la schimbarea statusului echipamentului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea statusului.' });
  }
});

// DELETE /api/admin/echipamente/:id — Ștergere fizică dacă nu are rezervări, altfel soft-delete (status = 'indisponibil')
router.delete('/echipamente/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [gasit] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Echipamentul nu a fost găsit.' });
    }

    // Verificăm dacă există în articole_rezervare
    const [articole] = await pool.query('SELECT COUNT(*) AS total FROM articole_rezervare WHERE echipament_id = ?', [id]);
    const areRezervari = articole[0].total > 0;

    if (areRezervari) {
      // Soft-delete sigur: setăm status = 'indisponibil' și stoc_disponibil = 0
      await pool.query("UPDATE echipamente SET status = 'indisponibil', stoc_disponibil = 0 WHERE id = ?", [id]);
      return res.json({
        mesaj: 'Echipamentul are rezervări asociate în istoric. A fost marcat ca indisponibil (soft-delete sigur) fără a afecta integritatea datelor.',
        softDeleted: true
      });
    } else {
      // Ștergere fizică sigură din catalog
      await pool.query('DELETE FROM echipamente WHERE id = ?', [id]);
      return res.json({
        mesaj: 'Echipamentul a fost șters definitiv din catalog.',
        softDeleted: false
      });
    }
  } catch (err) {
    console.error('Eroare la ștergerea echipamentului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la ștergerea echipamentului.' });
  }
});

// POST /api/admin/categorii — Creare categorie nouă
router.post('/categorii', async (req, res) => {
  try {
    const { nume, slug, descriere } = req.body;
    const numeFinal = (nume || '').trim();
    if (!numeFinal) {
      return res.status(400).json({ mesaj: 'Numele categoriei este obligatoriu.' });
    }

    const slugFinal = (slug && slug.trim())
      ? slug.trim().toLowerCase().replace(/\s+/g, '-')
      : numeFinal.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

    const descriereFinal = descriere !== undefined ? String(descriere).trim() : `Echipamente din categoria ${numeFinal}`;

    // Verifică unicitate
    const [existenta] = await pool.query('SELECT id FROM categorii WHERE nume = ? OR slug = ?', [numeFinal, slugFinal]);
    if (existenta.length > 0) {
      return res.status(400).json({ mesaj: 'O categorie cu acest nume sau slug există deja.' });
    }

    const [rezultat] = await pool.query(
      'INSERT INTO categorii (nume, slug, descriere) VALUES (?, ?, ?)',
      [numeFinal, slugFinal, descriereFinal]
    );

    const [creata] = await pool.query('SELECT * FROM categorii WHERE id = ?', [rezultat.insertId]);

    return res.status(201).json({
      mesaj: 'Categoria a fost creată cu succes.',
      categorie: creata[0]
    });
  } catch (err) {
    console.error('Eroare la crearea categoriei:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la crearea categoriei.' });
  }
});

// ==========================================
// 2. GESTIUNE UTILIZATORI & ROLURI
// ==========================================

const USER_PUBLIC_COLUMNS =
  'id, nume_complet, nume_companie, email, telefon, rol, aprobat, blacklisted, motiv_blacklist, blacklist_ridicat_la, creat_la';

async function seteazaAprobareCont(id, aprobatNou) {
  await pool.query('UPDATE utilizatori SET aprobat = ? WHERE id = ?', [aprobatNou ? 1 : 0, id]);
  const [actualizat] = await pool.query(`SELECT ${USER_PUBLIC_COLUMNS} FROM utilizatori WHERE id = ?`, [id]);
  return actualizat[0] || null;
}

// GET /api/admin/utilizatori — Returnează toți utilizatorii fără parola_hash, cu reputație calculată
router.get('/utilizatori', async (req, res) => {
  try {
    const [utilizatori] = await pool.query(`
      SELECT
        u.id,
        u.nume_complet,
        u.nume_companie,
        u.email,
        u.telefon,
        u.rol,
        u.aprobat,
        u.blacklisted,
        u.motiv_blacklist,
        u.blacklist_ridicat_la,
        u.creat_la,
        (SELECT COUNT(*) FROM rezervari r WHERE r.utilizator_id = u.id) AS total_rezervari
      FROM utilizatori u
      ORDER BY u.aprobat ASC, u.id DESC
    `);

    const reputatiiMap = await obtineReputatiiPentruUtilizatori(utilizatori.map((u) => u.id));
    const utilizatoriCuReputatie = utilizatori.map((u) => {
      const rep = reputatiiMap[u.id] || {};
      return {
        ...u,
        reputatie: rep.reputatie || 'nou',
        blacklisted: rep.blacklisted !== undefined ? rep.blacklisted : Number(u.blacklisted || 0),
        blacklisted_manual: rep.blacklisted_manual !== undefined ? rep.blacklisted_manual : Number(u.blacklisted || 0),
        motiv_blacklist: rep.motiv_blacklist !== undefined ? rep.motiv_blacklist : u.motiv_blacklist,
        nr_returnate: rep.nr_returnate || 0,
        nr_anulate: rep.nr_anulate || 0,
        nr_daune: rep.nr_daune || 0
      };
    });

    return res.json({ utilizatori: utilizatoriCuReputatie });
  } catch (err) {
    console.error('Eroare la listarea utilizatorilor:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la încărcarea listei de utilizatori.' });
  }
});

// PATCH /api/admin/utilizatori/:id/blacklist — Adaugă sau scoate un client din Blacklist (manual și automat)
router.patch('/utilizatori/:id/blacklist', async (req, res) => {
  try {
    const { id } = req.params;
    const { blacklisted, motiv } = req.body;

    if (typeof blacklisted !== 'boolean') {
      return res.status(400).json({ mesaj: 'Câmpul blacklisted trebuie să fie boolean (true/false).' });
    }

    if (Number(id) === Number(req.utilizator.id)) {
      return res.status(400).json({ mesaj: 'Nu îți poți modifica propriul status de blacklist.' });
    }

    const [gasit] = await pool.query(
      'SELECT id, nume_complet, rol FROM utilizatori WHERE id = ?',
      [id]
    );
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    if (gasit[0].rol !== 'client') {
      return res.status(400).json({ mesaj: 'Statusul Blacklist se aplică exclusiv conturilor de client.' });
    }

    if (blacklisted) {
      const motivFinal =
        motiv && String(motiv).trim()
          ? String(motiv).trim().slice(0, 255)
          : 'Blacklist manual aplicat de administrator';
      await pool.query(
        'UPDATE utilizatori SET blacklisted = 1, motiv_blacklist = ? WHERE id = ?',
        [motivFinal, id]
      );
    } else {
      // Resetăm și timestamp-ul blacklist_ridicat_la astfel încât incidentele/anulările vechi să nu reblocheze automat clientul
      await pool.query(
        'UPDATE utilizatori SET blacklisted = 0, motiv_blacklist = NULL, blacklist_ridicat_la = NOW() WHERE id = ?',
        [id]
      );
    }

    const rep = await calculeazaReputatieClient(id);
    const [actualizat] = await pool.query(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM utilizatori WHERE id = ?`,
      [id]
    );

    return res.json({
      mesaj: blacklisted
        ? `Utilizatorul ${gasit[0].nume_complet} a fost adăugat în Blacklist.`
        : `Utilizatorul ${gasit[0].nume_complet} a fost scos din Blacklist.`,
      utilizator: {
        ...actualizat[0],
        ...rep
      }
    });
  } catch (err) {
    console.error('Eroare la actualizarea statusului blacklist:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea statusului blacklist.' });
  }
});

// PATCH /api/admin/utilizatori/:id/aproba — Aprobă cont intern (aprobat = 1) sau revocă dacă body.aprobat === false
router.patch('/utilizatori/:id/aproba', async (req, res) => {
  try {
    const { id } = req.params;
    const aprobatSolicitat =
      req.body && typeof req.body.aprobat === 'boolean' ? req.body.aprobat : true;

    const [gasit] = await pool.query(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM utilizatori WHERE id = ?`,
      [id]
    );
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    if (!aprobatSolicitat) {
      if (Number(id) === Number(req.utilizator.id)) {
        return res.status(400).json({ mesaj: 'Nu îți poți revoca propriul acces de administrator.' });
      }
      if (gasit[0].rol === 'admin') {
        return res.status(403).json({ mesaj: 'Conturile de administrator nu pot fi revocate.' });
      }
      const actualizat = await seteazaAprobareCont(id, false);
      return res.json({
        mesaj: `Accesul utilizatorului ${actualizat.nume_complet} a fost revocat.`,
        utilizator: actualizat
      });
    }

    if (Number(gasit[0].aprobat) === 1) {
      return res.json({
        mesaj: `Contul utilizatorului ${gasit[0].nume_complet} este deja aprobat.`,
        utilizator: gasit[0]
      });
    }

    const actualizat = await seteazaAprobareCont(id, true);
    return res.json({
      mesaj: `Contul utilizatorului ${actualizat.nume_complet} a fost aprobat cu succes.`,
      utilizator: actualizat
    });
  } catch (err) {
    console.error('Eroare la aprobarea/revocarea contului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea aprobării contului.' });
  }
});

// PATCH /api/admin/utilizatori/:id/revoca-operator — Revocă accesul unui operator aprobat (aprobat = 0)
router.patch('/utilizatori/:id/revoca-operator', async (req, res) => {
  try {
    const { id } = req.params;

    if (Number(id) === Number(req.utilizator.id)) {
      return res.status(400).json({ mesaj: 'Nu îți poți revoca propriul acces de administrator.' });
    }

    const [gasit] = await pool.query(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM utilizatori WHERE id = ?`,
      [id]
    );
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    if (gasit[0].rol === 'admin') {
      return res.status(403).json({ mesaj: 'Nu este permisă revocarea unui cont de administrator.' });
    }

    if (gasit[0].rol !== 'operator') {
      return res.status(400).json({ mesaj: 'Revocarea accesului se aplică doar conturilor cu rol de operator.' });
    }

    if (Number(gasit[0].aprobat) === 0) {
      return res.json({
        mesaj: `Accesul operatorului ${gasit[0].nume_complet} este deja revocat.`,
        utilizator: gasit[0]
      });
    }

    const actualizat = await seteazaAprobareCont(id, false);
    return res.json({
      mesaj: `Accesul operatorului ${actualizat.nume_complet} a fost revocat. Contul nu se mai poate autentifica în panoul Operator.`,
      utilizator: actualizat
    });
  } catch (err) {
    console.error('Eroare la revocarea operatorului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la revocarea accesului operatorului.' });
  }
});

// DELETE /api/admin/utilizatori/:id — Respinge/șterge cont (sau dezactivează curat dacă are istoric în DB)
router.delete('/utilizatori/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (Number(id) === Number(req.utilizator.id)) {
      return res.status(400).json({ mesaj: 'Nu îți poți șterge propriul cont de administrator.' });
    }

    const [gasit] = await pool.query(
      'SELECT id, nume_complet, rol, aprobat FROM utilizatori WHERE id = ?',
      [id]
    );
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    if (gasit[0].rol === 'admin') {
      return res.status(403).json({ mesaj: 'Nu este permisă ștergerea unui cont de administrator.' });
    }

    const [[activeRez]] = await pool.query(
      "SELECT COUNT(*) AS total FROM rezervari WHERE utilizator_id = ? AND status IN ('in_asteptare', 'confirmata', 'predata')",
      [id]
    );
    if (Number(activeRez.total || 0) > 0) {
      return res.status(400).json({
        mesaj: 'Contul are rezervări active în derulare și nu poate fi șters.'
      });
    }

    const [[istoricRez]] = await pool.query(
      'SELECT COUNT(*) AS total FROM rezervari WHERE utilizator_id = ?',
      [id]
    );
    let totalDaune = 0;
    try {
      const [[istoricDaune]] = await pool.query(
        'SELECT COUNT(*) AS total FROM rapoarte_dauna WHERE operator_id = ?',
        [id]
      );
      totalDaune = Number(istoricDaune.total || 0);
    } catch (err) {
      // Ignoră dacă tabela rapoarte_dauna nu există
    }

    if (Number(istoricRez.total || 0) > 0 || totalDaune > 0) {
      const actualizat = await seteazaAprobareCont(id, false);
      return res.json({
        mesaj: `Contul utilizatorului ${gasit[0].nume_complet} are înregistrări istorice în platformă și a fost dezactivat curat (acces revocat).`,
        stersDefinitiv: false,
        dezactivat: true,
        utilizator: actualizat
      });
    }

    try {
      await pool.query('DELETE FROM notificari WHERE utilizator_id = ?', [id]);
    } catch (err) {
      // Ignoră dacă tabela notificari nu există
    }

    await pool.query('DELETE FROM utilizatori WHERE id = ?', [id]);
    return res.json({
      mesaj: `Contul utilizatorului ${gasit[0].nume_complet} a fost șters definitiv.`,
      stersDefinitiv: true
    });
  } catch (err) {
    console.error('Eroare la ștergerea utilizatorului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la ștergerea contului.' });
  }
});

// PATCH /api/admin/utilizatori/:id/rol — Schimbă rolul unui utilizator cu delimitare strictă după domeniu (@rentcam.ro)
router.patch('/utilizatori/:id/rol', async (req, res) => {
  try {
    const { id } = req.params;
    const { rol } = req.body;

    const roluriPermise = ['client', 'operator', 'admin'];
    if (!rol || !roluriPermise.includes(rol)) {
      return res.status(400).json({
        mesaj: `Rolul trebuie să fie unul dintre: ${roluriPermise.join(', ')}.`
      });
    }

    // Adminul curent nu are voie să își schimbe propriul rol (previne pierderea accesului)
    if (Number(id) === Number(req.utilizator.id)) {
      return res.status(400).json({
        mesaj: 'Nu îți poți modifica propriul rol de administrator din rațiuni de securitate.'
      });
    }

    const [gasit] = await pool.query('SELECT id, nume_complet, email, rol, aprobat FROM utilizatori WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    const emailUtilizator = String(gasit[0].email || '').trim().toLowerCase();
    const esteIntern = emailUtilizator.endsWith('@rentcam.ro');

    if (esteIntern && rol === 'client') {
      return res.status(400).json({
        mesaj: 'Conturile interne (@rentcam.ro) nu pot primi rolul de client. Roluri permise: operator sau admin.'
      });
    }

    if (!esteIntern && (rol === 'operator' || rol === 'admin')) {
      return res.status(400).json({
        mesaj: 'Rolurile interne (operator / admin) pot fi atribuite exclusiv conturilor cu adresă @rentcam.ro.'
      });
    }

    await pool.query('UPDATE utilizatori SET rol = ? WHERE id = ?', [rol, id]);

    const [actualizat] = await pool.query(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM utilizatori WHERE id = ?`,
      [id]
    );

    return res.json({
      mesaj: `Rolul utilizatorului ${gasit[0].nume_complet} a fost actualizat la '${rol}'.`,
      utilizator: actualizat[0]
    });
  } catch (err) {
    console.error('Eroare la schimbarea rolului utilizatorului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea rolului.' });
  }
});

// ==========================================
// 3. RAPOARTE & KPI FINANCIARI
// ==========================================

// GET /api/admin/rapoarte — Statistici agregate financiare și operaționale
router.get('/rapoarte', async (req, res) => {
  try {
    // 1. Venit chirii confirmate/predate/returnate
    const [venitRows] = await pool.query(`
      SELECT
        COALESCE(SUM(total_chirie), 0) AS venit_chirii_confirmate,
        COUNT(*) AS total_rezervari_valide
      FROM rezervari
      WHERE status IN ('confirmata', 'predata', 'returnata')
    `);
    const venitChiriiConfirmate = Number(venitRows[0].venit_chirii_confirmate);

    // 2. Garanții active (confirmate sau predate)
    const [garantiiRows] = await pool.query(`
      SELECT
        COALESCE(SUM(total_garantie), 0) AS garantii_active,
        COUNT(*) AS total_rezervari_active
      FROM rezervari
      WHERE status IN ('confirmata', 'predata')
    `);
    const garantiiActive = Number(garantiiRows[0].garantii_active);

    // 3. Total rezervări și distribuția pe status
    const [distributieRows] = await pool.query(`
      SELECT status, COUNT(*) AS count, COALESCE(SUM(total_chirie), 0) AS valoare
      FROM rezervari
      GROUP BY status
    `);

    let totalRezervari = 0;
    const statusuriMap = {
      in_asteptare: 0,
      confirmata: 0,
      predata: 0,
      returnata: 0,
      anulata: 0
    };

    distributieRows.forEach((r) => {
      const cnt = Number(r.count);
      totalRezervari += cnt;
      if (statusuriMap.hasOwnProperty(r.status)) {
        statusuriMap[r.status] = cnt;
      }
    });

    // 4. Număr total de utilizatori și distribuție pe roluri
    const [utilizatoriStats] = await pool.query(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN rol = 'client' THEN 1 ELSE 0 END) AS clienti,
        SUM(CASE WHEN rol = 'operator' THEN 1 ELSE 0 END) AS operatori,
        SUM(CASE WHEN rol = 'admin' THEN 1 ELSE 0 END) AS admini
      FROM utilizatori
    `);

    // 5. Număr total echipamente și valoare stoc
    const [echipamenteStats] = await pool.query(`
      SELECT
        COUNT(*) AS total_echipamente,
        COALESCE(SUM(stoc_total), 0) AS total_unitati_stoc,
        COALESCE(SUM(stoc_disponibil), 0) AS total_unitati_disponibile,
        COALESCE(SUM(stoc_total * pret_1_zi), 0) AS valoare_estimata_inventar
      FROM echipamente
    `);

    // 6. Top 6 echipamente după numărul de închirieri și venitul generat
    const [topEchipamente] = await pool.query(`
      SELECT
        e.id,
        e.cod_echipament,
        e.nume,
        e.categorie,
        e.marca,
        e.imagine_url,
        e.pret_1_zi,
        COUNT(ar.id) AS numar_inchirieri,
        COALESCE(SUM(ar.cantitate), 0) AS unitati_inchiriate,
        COALESCE(SUM(ar.cantitate * ar.pret_unitar), 0) AS venit_generat
      FROM echipamente e
      LEFT JOIN articole_rezervare ar ON e.id = ar.echipament_id
      LEFT JOIN rezervari r ON ar.rezervare_id = r.id AND r.status IN ('confirmata', 'predata', 'returnata')
      GROUP BY e.id
      ORDER BY numar_inchirieri DESC, venit_generat DESC
      LIMIT 6
    `);

    return res.json({
      statistici: {
        venit_chirii_confirmate: venitChiriiConfirmate,
        garantii_active: garantiiActive,
        total_rezervari: totalRezervari,
        distributie_rezervari: statusuriMap,
        detalii_status: distributieRows,
        utilizatori: {
          total: Number(utilizatoriStats[0].total || 0),
          clienti: Number(utilizatoriStats[0].clienti || 0),
          operatori: Number(utilizatoriStats[0].operatori || 0),
          admini: Number(utilizatoriStats[0].admini || 0)
        },
        inventar: {
          total_echipamente: Number(echipamenteStats[0].total_echipamente || 0),
          total_unitati_stoc: Number(echipamenteStats[0].total_unitati_stoc || 0),
          total_unitati_disponibile: Number(echipamenteStats[0].total_unitati_disponibile || 0),
          valoare_estimata_inventar: Number(echipamenteStats[0].valoare_estimata_inventar || 0)
        },
        top_echipamente: topEchipamente
      }
    });
  } catch (err) {
    console.error('Eroare la generarea rapoartelor de admin:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la generarea rapoartelor.' });
  }
});

// ==========================================
// 4. TRIGGER MANUAL PENTRU DEMO: JOB ÎNTÂRZIERI
// ==========================================
const { verificaIntarzieri } = require('../services/lateFeeJob');

// POST /api/admin/ruleaza-job-intarzieri — Execută verificarea întârzierilor la cerere pentru demonstrație la laborator
router.post('/ruleaza-job-intarzieri', async (req, res) => {
  try {
    const rezultat = await verificaIntarzieri();
    return res.json({
      mesaj: 'Jobul de verificare a întârzierilor a fost executat cu succes.',
      detalii: rezultat
    });
  } catch (err) {
    console.error('Eroare la rularea manuală a jobului de întârzieri:', err);
    return res.status(500).json({ mesaj: 'Eroare la rularea jobului de calcul întârzieri.' });
  }
});

module.exports = router;
