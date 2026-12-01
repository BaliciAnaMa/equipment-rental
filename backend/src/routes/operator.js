// backend/src/routes/operator.js
// Rute dedicate ghișeului de predare/primire pentru Operator și Admin
// Include upload poze daună în S3 cu validare Magic Bytes și thumbnail WebP,
// alocare tranzacțională a unităților fizice la predare (SELECT FOR UPDATE)
// și retur parțial / complet cu recalculare în bani întregi.

const express = require('express');
const router = express.Router();
const multer = require('multer');
const pool = require('../db');
const { verificaToken } = require('../middleware/auth');
const { uploadImageWithThumbnail } = require('../services/s3Storage');
const { ronToBani, baniToRon, calculeazaTaxaIntarziere, calculeazaRetinereGarantie } = require('../services/pricingEngine');
const { notificaPredareRetur } = require('../services/emailService');
const { obtineReputatiiPentruUtilizatori } = require('../services/reputatieService');

// Configurare Multer în memorie cu limită de 5 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB
  }
});

// Middleware verificare rol: permis doar pentru operator sau admin
function verificaRolOperator(req, res, next) {
  if (req.utilizator && (req.utilizator.rol === 'operator' || req.utilizator.rol === 'admin')) {
    return next();
  }
  return res.status(403).json({ mesaj: 'Acces restricționat. Necesită rol de operator sau admin.' });
}

router.use(verificaToken, verificaRolOperator);

// =========================================================================
// 0. LISTARE REZERVĂRI CU REPUTAȚIE CLIENT (`GET /api/operator/rezervari`)
// =========================================================================
router.get('/rezervari', async (req, res) => {
  try {
    const { status, q } = req.query;

    let querySql = `
      SELECT r.*,
             u.nume_complet AS client_nume,
             u.nume_companie AS client_companie,
             u.email AS client_email,
             u.telefon AS client_telefon
      FROM rezervari r
      JOIN utilizatori u ON r.utilizator_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== 'toate') {
      querySql += ' AND r.status = ?';
      params.push(status);
    }

    if (q && q.trim()) {
      querySql += ' AND (r.cod_rezervare LIKE ? OR u.nume_complet LIKE ? OR u.telefon LIKE ? OR u.email LIKE ?)';
      const cautare = `%${q.trim()}%`;
      params.push(cautare, cautare, cautare, cautare);
    }

    querySql += ' ORDER BY r.creat_la DESC, r.id DESC';

    const [rezervari] = await pool.query(querySql, params);
    if (rezervari.length === 0) {
      return res.json({ rezervari: [] });
    }

    const rezervareIds = rezervari.map((r) => r.id);
    const [articole] = await pool.query(
      `SELECT ar.*, e.nume AS echipament_nume, e.cod_echipament, e.categorie, e.imagine_url
       FROM articole_rezervare ar
       JOIN echipamente e ON ar.echipament_id = e.id
       WHERE ar.rezervare_id IN (?)`,
      [rezervareIds]
    );

    const mapArticole = {};
    for (const a of articole) {
      if (!mapArticole[a.rezervare_id]) mapArticole[a.rezervare_id] = [];
      mapArticole[a.rezervare_id].push(a);
    }

    const reputatiiMap = await obtineReputatiiPentruUtilizatori(rezervari.map((r) => r.utilizator_id));

    const rezultat = rezervari.map((r) => {
      const rep = reputatiiMap[r.utilizator_id] || {};
      return {
        ...r,
        articole: mapArticole[r.id] || [],
        reputatie: rep.reputatie || 'nou',
        motiv_blacklist: rep.motiv_blacklist || null,
        nr_returnate: rep.nr_returnate || 0,
        nr_anulate: rep.nr_anulate || 0,
        nr_daune: rep.nr_daune || 0
      };
    });

    return res.json({ rezervari: rezultat });
  } catch (err) {
    console.error('[Operator] Eroare la listarea rezervărilor:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la citirea rezervărilor.' });
  }
});

// =========================================================================
// 1. UPLOAD POZE DE DAUNĂ / PRIMIRE ÎN S3 (`POST /api/operator/upload-dauna`)
// =========================================================================
router.post('/upload-dauna', upload.single('imagine'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ mesaj: 'Niciun fișier nu a fost încărcat.' });
    }

    const { buffer, originalname, mimetype } = req.file;

    // Upload securizat în S3 folderul 'daune' cu validare Magic Bytes
    const rezultat = await uploadImageWithThumbnail({
      buffer,
      originalname,
      mimetype,
      folder: 'daune'
    });

    return res.status(200).json({
      mesaj: 'Fotografia de daună a fost încărcată cu succes în S3.',
      ...rezultat
    });
  } catch (err) {
    console.error('[Operator] Eroare la încărcarea pozei de daună în S3:', err.message);
    return res.status(400).json({
      mesaj: err.message || 'Eroare la validarea sau încărcarea imaginii de daună.'
    });
  }
});

// =========================================================================
// 2. LISTARE UNITĂȚI FIZICE ȘI STOCURI DETALIATE (`GET /api/operator/unitati`)
// =========================================================================
router.get('/unitati', async (req, res) => {
  try {
    const { echipamentId, status } = req.query;
    let querySql = `
      SELECT u.*, e.nume AS echipament_nume, e.cod_echipament, e.categorie, e.imagine_url
      FROM unitati_fizice u
      JOIN echipamente e ON u.echipament_id = e.id
      WHERE 1=1
    `;
    const params = [];

    if (echipamentId) {
      querySql += ' AND u.echipament_id = ?';
      params.push(echipamentId);
    }
    if (status && status !== 'toate') {
      querySql += ' AND u.status = ?';
      params.push(status);
    }

    querySql += ' ORDER BY u.echipament_id ASC, u.cod_inventar ASC';

    const [unitati] = await pool.query(querySql, params);
    return res.json({ unitati });
  } catch (err) {
    console.error('[Operator] Eroare la citirea unităților fizice:', err);
    return res.status(500).json({ mesaj: 'Eroare la citirea unităților fizice.' });
  }
});

// =========================================================================
// 3. PREDARE TRANZACȚIONALĂ CU BLOCARE PE RÂNDURI (`POST /api/operator/rezervari/:id/predare`)
// =========================================================================
router.post('/rezervari/:id/predare', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const { unitatiSelectate, observatiiPredare } = req.body;

    await connection.beginTransaction();

    // 1. Găsim rezervarea cu SELECT ... FOR UPDATE
    let queryRez = 'SELECT r.*, u.nume_complet, u.email FROM rezervari r JOIN utilizatori u ON r.utilizator_id = u.id WHERE r.id = ? FOR UPDATE';
    let paramRez = [id];
    if (isNaN(id)) {
      queryRez = 'SELECT r.*, u.nume_complet, u.email FROM rezervari r JOIN utilizatori u ON r.utilizator_id = u.id WHERE r.cod_rezervare = ? FOR UPDATE';
      paramRez = [id];
    }

    const [rezRows] = await connection.query(queryRez, paramRez);
    if (rezRows.length === 0) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ mesaj: 'Rezervarea nu a fost găsită.' });
    }

    const rez = rezRows[0];

    if (rez.status !== 'confirmata' && rez.status !== 'in_asteptare') {
      await connection.rollback();
      connection.release();
      return res.status(400).json({
        mesaj: `Rezervarea nu poate fi predată deoarece are statusul '${rez.status}'.`
      });
    }

    // 2. Citim articolele rezervării
    const [articole] = await connection.query(
      'SELECT * FROM articole_rezervare WHERE rezervare_id = ?',
      [rez.id]
    );

    const unitatiAlocate = [];

    // Dacă operatorul a trimis serii specifice manual:
    if (Array.isArray(unitatiSelectate) && unitatiSelectate.length > 0) {
      for (const uId of unitatiSelectate) {
        const [uRow] = await connection.query(
          'SELECT * FROM unitati_fizice WHERE id = ? FOR UPDATE',
          [uId]
        );
        if (uRow.length === 0 || uRow[0].status !== 'disponibil') {
          await connection.rollback();
          connection.release();
          return res.status(409).json({
            mesaj: `Conflict concurență: Unitatea fizică cu ID ${uId} nu mai este disponibilă (deja alocată sau în mentenanță).`
          });
        }
        unitatiAlocate.push(uRow[0]);
      }
    } else {
      // Alocare automată pe fiecare articol cu `SELECT ... FOR UPDATE`
      for (const art of articole) {
        const cantitateNecesar = art.cantitate;
        const [unitatiLibere] = await connection.query(
          `SELECT * FROM unitati_fizice 
           WHERE echipament_id = ? AND status = 'disponibil' 
           LIMIT ? FOR UPDATE`,
          [art.echipament_id, cantitateNecesar]
        );

        if (unitatiLibere.length < cantitateNecesar) {
          await connection.rollback();
          connection.release();
          return res.status(409).json({
            mesaj: `Conflict: Stoc insuficient de unități fizice disponibile pentru articolul ID ${art.echipament_id}.`
          });
        }

        unitatiAlocate.push(...unitatiLibere);
      }
    }

    // 3. Marcăm unitățile fizice ca 'in_chirie' și creăm înregistrările de alocare
    for (const unit of unitatiAlocate) {
      await connection.query(
        "UPDATE unitati_fizice SET status = 'in_chirie' WHERE id = ?",
        [unit.id]
      );

      await connection.query(
        `INSERT INTO alocari_unitati_rezervare (rezervare_id, unitate_fizica_id, status_alocare, data_predare_reala)
         VALUES (?, ?, 'predat', NOW())`,
        [rez.id, unit.id]
      );
    }

    // 4. Actualizăm rezervarea la 'predata'
    let observatiiFinale = rez.observatii;
    if (observatiiPredare && typeof observatiiPredare === 'string' && observatiiPredare.trim()) {
      observatiiFinale = rez.observatii && rez.observatii.trim()
        ? `${rez.observatii.trim()} | [Predat]: ${observatiiPredare.trim()}`
        : `[Predat]: ${observatiiPredare.trim()}`;
    }

    await connection.query(
      "UPDATE rezervari SET status = 'predata', observatii = ? WHERE id = ?",
      [observatiiFinale, rez.id]
    );

    await connection.commit();
    connection.release();

    // 5. Trimitem e-mail și notificare clientului
    const seriiAlocate = unitatiAlocate.map(u => `${u.cod_inventar} (${u.numar_serie})`);
    notificaPredareRetur({
      client: {
        id: rez.utilizator_id,
        nume_complet: rez.nume_complet,
        email: rez.email
      },
      rezervare: rez,
      actiune: 'predare',
      detalii: { seriiAlocate }
    }).catch(() => {});

    return res.status(200).json({
      mesaj: 'Echipamentele au fost alocate și predate cu succes.',
      rezervareId: rez.id,
      status: 'predata',
      unitatiAlocate: seriiAlocate
    });
  } catch (err) {
    await connection.rollback();
    connection.release();
    console.error('[Operator] Eroare la predarea echipamentelor:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la procesarea predării.' });
  }
});

// =========================================================================
// 4. RETURNĂRI PARȚIALE & RECEPȚIE RETUR (`POST /api/operator/rezervari/:id/retur-partial`)
// =========================================================================
router.post('/rezervari/:id/retur-partial', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const {
      unitatiReturnate, // Array de unitate_fizica_id returnate acum
      dauneUnitati,     // Obiect: { [unitateId]: { areDauna: bool, descriere: string, sumaRetinutaRon: number, poze: [] } }
      observatiiRetur,
      pozeDaunaGenerale // Array de URL-uri S3
    } = req.body;

    if (!Array.isArray(unitatiReturnate) || unitatiReturnate.length === 0) {
      connection.release();
      return res.status(400).json({ mesaj: 'Trebuie să selectezi cel puțin o unitate fizică pentru returnare.' });
    }

    await connection.beginTransaction();

    let queryRez = 'SELECT r.*, u.nume_complet, u.email FROM rezervari r JOIN utilizatori u ON r.utilizator_id = u.id WHERE r.id = ? FOR UPDATE';
    let paramRez = [id];
    if (isNaN(id)) {
      queryRez = 'SELECT r.*, u.nume_complet, u.email FROM rezervari r JOIN utilizatori u ON r.utilizator_id = u.id WHERE r.cod_rezervare = ? FOR UPDATE';
      paramRez = [id];
    }

    const [rezRows] = await connection.query(queryRez, paramRez);
    if (rezRows.length === 0) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ mesaj: 'Rezervarea nu a fost găsită.' });
    }

    const rez = rezRows[0];

    // Căutăm toate alocările active ale rezervării
    const [alocari] = await connection.query(
      `SELECT a.*, u.cod_inventar, u.numar_serie, u.echipament_id, e.garantie, e.pret_1_zi
       FROM alocari_unitati_rezervare a
       JOIN unitati_fizice u ON a.unitate_fizica_id = u.id
       JOIN echipamente e ON u.echipament_id = e.id
       WHERE a.rezervare_id = ? AND a.status_alocare = 'predat'
       FOR UPDATE`,
      [rez.id]
    );

    let totalGarantieRetinutaBani = ronToBani(rez.garantie_retinuta || 0);
    const unitatiNumeReturnate = [];
    const unitatiNumeRamase = [];
    const toatePozeleDauna = Array.isArray(pozeDaunaGenerale) ? [...pozeDaunaGenerale] : [];

    for (const alocare of alocari) {
      const uId = alocare.unitate_fizica_id;
      const esteReturnatAcum = unitatiReturnate.includes(uId);

      if (esteReturnatAcum) {
        unitatiNumeReturnate.push(`${alocare.cod_inventar} (${alocare.numar_serie})`);
        const dauna = dauneUnitati && dauneUnitati[uId];
        const areDauna = dauna && (dauna.areDauna || Number(dauna.sumaRetinutaRon) > 0);

        const statusUnitateNou = areDauna ? 'mentenanta' : 'disponibil';
        const statusAlocareNou = areDauna ? 'returnat_dauna' : 'returnat_ok';

        // Marcăm unitatea fizică ca disponibilă (sau în mentenanță)
        await connection.query(
          'UPDATE unitati_fizice SET status = ? WHERE id = ?',
          [statusUnitateNou, uId]
        );

        // Dacă are poze de daună asociate
        let pozeJson = null;
        if (dauna && Array.isArray(dauna.poze) && dauna.poze.length > 0) {
          pozeJson = JSON.stringify(dauna.poze);
          toatePozeleDauna.push(...dauna.poze);
        }

        await connection.query(
          `UPDATE alocari_unitati_rezervare 
           SET status_alocare = ?, data_retur_reala = NOW(), observatii_retur = ?, poze_dauna = ?
           WHERE id = ?`,
          [statusAlocareNou, (dauna && dauna.descriere) || observatiiRetur || null, pozeJson, alocare.id]
        );

        // Creăm raport de daună dacă este cazul
        if (areDauna) {
          const sumaRetinutaUnitateBani = ronToBani(dauna.sumaRetinutaRon || 0);
          totalGarantieRetinutaBani += sumaRetinutaUnitateBani;

          await connection.query(
            `INSERT INTO rapoarte_dauna (rezervare_id, unitate_fizica_id, operator_id, tip_dauna, descriere, suma_retinuta, poze_urls)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              rez.id,
              uId,
              req.utilizator.id,
              dauna.tipDauna || 'Defecțiune / Zgârieturi',
              dauna.descriere || 'Constatare daună la recepție retur',
              baniToRon(sumaRetinutaUnitateBani),
              JSON.stringify(dauna.poze || [])
            ]
          );
        }
      } else {
        unitatiNumeRamase.push(`${alocare.cod_inventar} (${alocare.numar_serie})`);
      }
    }

    // Verificăm dacă mai rămân unități în custodie
    const maiSuntActive = unitatiNumeRamase.length > 0;
    const statusRezervareNou = maiSuntActive ? 'predata' : 'returnata';

    const garantieTotalaBani = ronToBani(rez.total_garantie);
    const garantieRambursataBani = Math.max(0, garantieTotalaBani - totalGarantieRetinutaBani);

    let observatiiFinale = rez.observatii || '';
    if (observatiiRetur && observatiiRetur.trim()) {
      observatiiFinale += ` | [Retur ${unitatiReturnate.length} unități]: ${observatiiRetur.trim()}`;
    }

    await connection.query(
      `UPDATE rezervari 
       SET status = ?, 
           garantie_retinuta = ?, 
           garantie_rambursata = ?, 
           observatii = ?,
           poze_dauna = ?
       WHERE id = ?`,
      [
        statusRezervareNou,
        baniToRon(totalGarantieRetinutaBani),
        baniToRon(garantieRambursataBani),
        observatiiFinale,
        toatePozeleDauna.length > 0 ? JSON.stringify(toatePozeleDauna) : null,
        rez.id
      ]
    );

    await connection.commit();
    connection.release();

    // Notificare client
    notificaPredareRetur({
      client: {
        id: rez.utilizator_id,
        nume_complet: rez.nume_complet,
        email: rez.email
      },
      rezervare: rez,
      actiune: maiSuntActive ? 'retur_partial' : 'retur',
      detalii: {
        unitatiReturnate: unitatiNumeReturnate,
        unitatiRamase: unitatiNumeRamase,
        daunaConstatata: totalGarantieRetinutaBani > 0,
        sumaRetinuta: baniToRon(totalGarantieRetinutaBani),
        garantieRambursata: baniToRon(garantieRambursataBani),
        pozeDauna: toatePozeleDauna
      }
    }).catch(() => {});

    return res.status(200).json({
      mesaj: maiSuntActive
        ? `S-a recepționat returnarea parțială a ${unitatiReturnate.length} unități.`
        : 'Toate echipamentele din rezervare au fost recepționate integral.',
      statusRezervare: statusRezervareNou,
      unitatiReturnate: unitatiNumeReturnate,
      unitatiRamase: unitatiNumeRamase,
      garantieRetinutaRon: baniToRon(totalGarantieRetinutaBani),
      garantieRambursataRon: baniToRon(garantieRambursataBani)
    });
  } catch (err) {
    await connection.rollback();
    connection.release();
    console.error('[Operator] Eroare la returnarea parțială/completă:', err);
    return res.status(500).json({ mesaj: 'Eroare la înregistrarea recepției returnării.' });
  }
});

// =========================================================================
// 5. RAPOARTE DE DAUNĂ DIN MYSQL (`GET /api/operator/rapoarte-dauna`)
// =========================================================================
router.get('/rapoarte-dauna', async (req, res) => {
  try {
    const [rapoarte] = await pool.query(`
      SELECT rd.*, 
             r.cod_rezervare, 
             u.cod_inventar, u.numar_serie,
             op.nume_complet AS operator_nume
      FROM rapoarte_dauna rd
      JOIN rezervari r ON rd.rezervare_id = r.id
      LEFT JOIN unitati_fizice u ON rd.unitate_fizica_id = u.id
      JOIN utilizatori op ON rd.operator_id = op.id
      ORDER BY rd.creat_la DESC
    `);
    return res.json({ rapoarte });
  } catch (err) {
    console.error('[Operator] Eroare la citirea rapoartelor de daună:', err);
    return res.status(500).json({ mesaj: 'Eroare la citirea rapoartelor de daună.' });
  }
});

module.exports = router;
