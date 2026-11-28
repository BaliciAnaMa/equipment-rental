// backend/src/routes/echipamente.js
// Rute echipamente: listare cu filtrare/căutare, categorii, detalii și actualizare stoc/status
const express = require('express');
const router = express.Router();
const pool = require('../db');
const { verificaToken } = require('../middleware/auth');

// Middleware verificare rol operator sau admin
function verificaRolOperator(req, res, next) {
  if (req.utilizator && (req.utilizator.rol === 'operator' || req.utilizator.rol === 'admin')) {
    return next();
  }
  return res.status(403).json({ mesaj: 'Acces restricționat. Necesită rol de operator sau admin.' });
}

// GET /api/echipamente/categorii — returnează lista categoriilor distincte
router.get('/categorii', async (req, res) => {
  try {
    const [randuri] = await pool.query(
      'SELECT DISTINCT categorie FROM echipamente WHERE categorie IS NOT NULL AND categorie != "" ORDER BY categorie ASC'
    );
    const categorii = randuri.map((r) => r.categorie);
    return res.json({ categorii });
  } catch (err) {
    console.error('Eroare la obținere categorii:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la citirea categoriilor.' });
  }
});

// GET /api/echipamente — listează echipamentele din `echipamente` (suport categorie și căutare q)
router.get('/', async (req, res) => {
  try {
    const { categorie, q } = req.query;
    let query = 'SELECT * FROM echipamente WHERE 1=1';
    const params = [];

    if (categorie && categorie !== 'Toate') {
      query += ' AND categorie = ?';
      params.push(categorie);
    }

    if (q && q.trim()) {
      query += ' AND (nume LIKE ? OR descriere LIKE ? OR marca LIKE ? OR cod_echipament LIKE ?)';
      const term = `%${q.trim()}%`;
      params.push(term, term, term, term);
    }

    query += ' ORDER BY id ASC';

    const [echipamente] = await pool.query(query, params);
    return res.json({ echipamente });
  } catch (err) {
    console.error('Eroare la obținere echipamente:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la citirea echipamentelor.' });
  }
});

// GET /api/echipamente/:id — returnează detaliile unui singur echipament
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let query = 'SELECT * FROM echipamente WHERE id = ?';
    let params = [id];

    // Dacă id-ul este numeric căutăm după id, altfel și după cod_echipament
    if (isNaN(id)) {
      query = 'SELECT * FROM echipamente WHERE cod_echipament = ?';
      params = [id];
    }

    const [echipamente] = await pool.query(query, params);

    if (echipamente.length === 0) {
      return res.status(404).json({ mesaj: 'Echipamentul căutat nu există.' });
    }

    return res.json({ echipament: echipamente[0] });
  } catch (err) {
    console.error('Eroare la citirea echipamentului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la citirea detaliilor echipamentului.' });
  }
});

// PATCH /api/echipamente/:id/stoc — actualizează stoc_total, stoc_disponibil și status (operator / admin)
router.patch('/:id/stoc', verificaToken, verificaRolOperator, async (req, res) => {
  try {
    const { id } = req.params;
    const { stoc_total, stoc_disponibil, status } = req.body;

    const totalNum = Number(stoc_total);
    const disponibilNum = Number(stoc_disponibil);

    if (isNaN(totalNum) || totalNum < 0 || !Number.isInteger(totalNum)) {
      return res.status(400).json({ mesaj: 'Valoarea stoc_total trebuie să fie un număr întreg mai mare sau egal cu 0.' });
    }

    if (isNaN(disponibilNum) || disponibilNum < 0 || !Number.isInteger(disponibilNum)) {
      return res.status(400).json({ mesaj: 'Valoarea stoc_disponibil trebuie să fie un număr întreg mai mare sau egal cu 0.' });
    }

    if (disponibilNum > totalNum) {
      return res.status(400).json({ mesaj: 'stoc_disponibil nu poate depăși stoc_total.' });
    }

    const statusuriPermise = ['disponibil', 'mentenanta', 'indisponibil'];
    if (!status || !statusuriPermise.includes(status)) {
      return res.status(400).json({
        mesaj: `Statusul trebuie să fie unul dintre: ${statusuriPermise.join(', ')}.`
      });
    }

    // Verifică existența echipamentului
    const [gasit] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);
    if (gasit.length === 0) {
      return res.status(404).json({ mesaj: 'Echipamentul specificat nu a fost găsit.' });
    }

    // Actualizează în baza de date
    await pool.query(
      'UPDATE echipamente SET stoc_total = ?, stoc_disponibil = ?, status = ? WHERE id = ?',
      [totalNum, disponibilNum, status, id]
    );

    const [actualizat] = await pool.query('SELECT * FROM echipamente WHERE id = ?', [id]);

    return res.json({
      mesaj: 'Stocul și statusul echipamentului au fost actualizate cu succes.',
      echipament: actualizat[0]
    });
  } catch (err) {
    console.error('Eroare la actualizarea stocului:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la actualizarea stocului echipamentului.' });
  }
});

module.exports = router;
