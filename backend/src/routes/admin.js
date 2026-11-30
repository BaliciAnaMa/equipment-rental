// backend/src/routes/admin.js
// Rute dedicate exclusiv panoului de administrare RentCam
// Protejate cu middleware de autentificare JWT + verificare rol === 'admin'
const express = require('express');
const router = express.Router();
const multer = require('multer');
const pool = require('../db');
const { verificaToken } = require('../middleware/auth');
const { uploadImageWithThumbnail } = require('../services/s3Storage');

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

// GET /api/admin/utilizatori — Returnează toți utilizatorii fără parola_hash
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
        u.creat_la,
        (SELECT COUNT(*) FROM rezervari r WHERE r.utilizator_id = u.id) AS total_rezervari
      FROM utilizatori u
      ORDER BY u.id DESC
    `);

    return res.json({ utilizatori });
  } catch (err) {
    console.error('Eroare la listarea utilizatorilor:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la încărcarea listei de utilizatori.' });
  }
});

// PATCH /api/admin/utilizatori/:id/rol — Schimbă rolul unui utilizator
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

    const [gasit] = await pool.query('SELECT id, nume_complet, email, rol FROM utilizatori WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul specificat nu există.' });
    }

    await pool.query('UPDATE utilizatori SET rol = ? WHERE id = ?', [rol, id]);

    const [actualizat] = await pool.query(
      'SELECT id, nume_complet, nume_companie, email, telefon, rol, creat_la FROM utilizatori WHERE id = ?',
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

module.exports = router;
