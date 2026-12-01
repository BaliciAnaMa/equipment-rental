// backend/src/routes/auth.js
// Rute de autentificare: register, login, me
const express = require('express');
const router = express.Router();

function valideazaTelefonInternational(telRaw) {
  if (!telRaw || !String(telRaw).trim()) return null;
  const telCurat = String(telRaw).trim();
  if (!/^[+]?[0-9\s()-]+$/.test(telCurat)) {
    return "Numărul de telefon poate conține doar cifre, spații, paranteze, cratime și prefixul +.";
  }
  const cifre = telCurat.replace(/\D/g, "");

  // România: +40 + exact 9 cifre (11 cifre total) sau 07/02/03 + exact 8 cifre (10 cifre total)
  if (telCurat.startsWith("+40") || (!telCurat.startsWith("+") && cifre.startsWith("40"))) {
    if (cifre.length !== 11 || (!cifre.startsWith("407") && !cifre.startsWith("402") && !cifre.startsWith("403"))) {
      return "Număr invalid pentru România: după +40 trebuie să introduci exact 9 cifre (ex: +40 722 123 456).";
    }
    return null;
  }
  if (!telCurat.startsWith("+") && cifre.startsWith("0")) {
    if (cifre.length !== 10 || (!cifre.startsWith("07") && !cifre.startsWith("02") && !cifre.startsWith("03"))) {
      return "Număr invalid pentru România: formatul național trebuie să aibă exact 10 cifre (ex: 0722 123 456).";
    }
    return null;
  }

  // UK: +44 + exact 10 cifre (12 cifre total)
  if (telCurat.startsWith("+44") || (!telCurat.startsWith("+") && cifre.startsWith("44"))) {
    if (cifre.length !== 12) {
      return "Număr invalid pentru UK: după +44 trebuie să introduci exact 10 cifre (ex: +44 7700 900077).";
    }
    return null;
  }

  // Alte numere internaționale cu prefix +
  if (telCurat.startsWith("+")) {
    if (cifre.length < 8 || cifre.length > 15) {
      return "Număr internațional invalid: trebuie să conțină între 8 și 15 cifre (ex: +49 151 23456789).";
    }
    return null;
  }

  return "Format invalid: folosește prefixul internațional (+40, +44 etc.) sau formatul național 07xx xxx xxx.";
}
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { verificaToken, JWT_SECRET } = require('../middleware/auth');
const { notificaResetareParola } = require('../services/emailService');

// POST /api/auth/register — Înregistrare utilizator cu delimitare strictă între conturi externe și interne (@rentcam.ro)
// - Email extern (nu se termină cu @rentcam.ro): rol = 'client', aprobat = 1 (acces imediat + token JWT)
// - Email intern (@rentcam.ro): rol = 'operator', aprobat = 0 (necesită aprobare de către admin)
router.post('/register', async (req, res) => {
  const eroareTel = valideazaTelefonInternational(req.body?.telefon);
  if (eroareTel) {
    return res.status(400).json({ mesaj: eroareTel });
  }
  try {
    const { nume_complet, nume_companie, email, telefon, parola } = req.body;

    if (!nume_complet || !email || !parola) {
      return res.status(400).json({ mesaj: 'Numele complet, emailul și parola sunt obligatorii.' });
    }

    const emailNormalizat = String(email).trim().toLowerCase();

    // Verifică dacă emailul există deja
    const [existenti] = await pool.query(
      'SELECT id FROM utilizatori WHERE email = ? LIMIT 1',
      [emailNormalizat]
    );

    if (existenti.length > 0) {
      return res.status(409).json({ mesaj: 'Există deja un cont asociat cu această adresă de email.' });
    }

    const salt = await bcrypt.genSalt(10);
    const parola_hash = await bcrypt.hash(parola, salt);

    const esteIntern = emailNormalizat.endsWith('@rentcam.ro');
    const rol = esteIntern ? 'operator' : 'client';
    const aprobat = esteIntern ? 0 : 1;

    const [rezultat] = await pool.query(
      `INSERT INTO utilizatori (nume_complet, nume_companie, email, telefon, parola_hash, rol, aprobat)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nume_complet, nume_companie || null, emailNormalizat, telefon || null, parola_hash, rol, aprobat]
    );

    const utilizatorNou = {
      id: rezultat.insertId,
      nume_complet,
      nume_companie: nume_companie || null,
      email: emailNormalizat,
      telefon: telefon || null,
      rol,
      aprobat
    };

    if (esteIntern) {
      return res.status(201).json({
        mesaj: 'Contul intern (@rentcam.ro) a fost creat cu rolul de operator și așteaptă aprobarea unui administrator.',
        necesitaAprobare: true,
        utilizator: utilizatorNou
      });
    }

    const token = jwt.sign(
      {
        id: utilizatorNou.id,
        email: utilizatorNou.email,
        rol: utilizatorNou.rol
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      mesaj: 'Cont creat cu succes.',
      token,
      utilizator: utilizatorNou
    });
  } catch (err) {
    console.error('Eroare la register:', err);
    return res.status(500).json({ mesaj: 'Eroare internă de server la crearea contului.' });
  }
});

// Configurare rate limiter strict pentru login (brute force protection)
const rateLimit = require('express-rate-limit');
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute
  max: 30, // max 30 încercări per IP în 15 minute
  message: { mesaj: 'Prea multe încercări de autentificare. Te rugăm să încerci din nou peste 15 minute.' },
  standardHeaders: true,
  legacyHeaders: false
});

// POST /api/auth/login — Verifică email + parolă, statusul de aprobare și folosește strict rolul existent în baza de date
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, parola } = req.body;

    if (!email || !parola) {
      return res.status(400).json({ mesaj: 'Emailul și parola sunt obligatorii.' });
    }

    const emailNormalizat = String(email).trim().toLowerCase();

    const [utilizatori] = await pool.query(
      'SELECT id, nume_complet, nume_companie, email, telefon, parola_hash, rol, aprobat FROM utilizatori WHERE email = ? LIMIT 1',
      [emailNormalizat]
    );

    if (utilizatori.length === 0) {
      return res.status(401).json({ mesaj: 'Email sau parolă incorectă.' });
    }

    const u = utilizatori[0];
    const parolaValida = await bcrypt.compare(parola, u.parola_hash);

    if (!parolaValida) {
      return res.status(401).json({ mesaj: 'Email sau parolă incorectă.' });
    }

    if (Number(u.aprobat) === 0) {
      return res.status(403).json({
        mesaj: 'Contul tău intern (@rentcam.ro) așteaptă aprobarea unui administrator.'
      });
    }

    // Securizare: autentifică utilizatorul strict cu rolul existent în baza de date
    const dateUtilizator = {
      id: u.id,
      nume_complet: u.nume_complet,
      nume_companie: u.nume_companie,
      email: u.email,
      telefon: u.telefon,
      rol: u.rol,
      aprobat: Number(u.aprobat)
    };

    const token = jwt.sign(
      {
        id: dateUtilizator.id,
        email: dateUtilizator.email,
        rol: dateUtilizator.rol
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      mesaj: 'Autentificare reușită.',
      token,
      utilizator: dateUtilizator
    });
  } catch (err) {
    console.error('Eroare la login:', err);
    return res.status(500).json({ mesaj: 'Eroare internă de server la autentificare.' });
  }
});

// GET /api/auth/me — Returnează profilul utilizatorului autentificat pe baza tokenului JWT
router.get('/me', verificaToken, async (req, res) => {
  try {
    const [utilizatori] = await pool.query(
      'SELECT id, nume_complet, nume_companie, email, telefon, rol, aprobat, creat_la FROM utilizatori WHERE id = ? LIMIT 1',
      [req.utilizator.id]
    );

    if (utilizatori.length === 0) {
      return res.status(404).json({ mesaj: 'Utilizatorul nu a fost găsit.' });
    }

    if (Number(utilizatori[0].aprobat) === 0) {
      return res.status(403).json({
        mesaj: 'Contul tău intern (@rentcam.ro) așteaptă aprobarea unui administrator.'
      });
    }

    return res.json({ utilizator: utilizatori[0] });
  } catch (err) {
    console.error('Eroare la obținere date profil:', err);
    return res.status(500).json({ mesaj: 'Eroare internă de server.' });
  }
});

// POST /api/auth/forgot-password — Generează token cu valabilitate 30 minute și trimite e-mail SMTP spre Mailpit
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !String(email).trim()) {
      return res.status(400).json({ mesaj: 'Te rugăm să introduci adresa de email.' });
    }

    const emailNormalizat = String(email).trim().toLowerCase();

    const [utilizatori] = await pool.query(
      'SELECT id, nume_complet, email FROM utilizatori WHERE email = ? LIMIT 1',
      [emailNormalizat]
    );

    if (utilizatori.length > 0) {
      const u = utilizatori[0];
      const token = crypto.randomBytes(32).toString('hex');

      await pool.query(
        'UPDATE utilizatori SET reset_token = ?, reset_token_expira = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?',
        [token, u.id]
      );

      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      const linkResetare = `${frontendUrl}/reset-password?token=${token}`;

      await notificaResetareParola({
        email: u.email,
        numeComplet: u.nume_complet,
        linkResetare
      });
    }

    return res.json({
      mesaj: 'Dacă adresa de email există în sistem, am trimis un mesaj cu linkul de resetare a parolei (valabil 30 de minute).'
    });
  } catch (err) {
    console.error('Eroare la forgot-password:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la inițierea resetării parolei.' });
  }
});

// POST /api/auth/reset-password — Validează token-ul și actualizează parola
router.post('/reset-password', async (req, res) => {
  try {
    const { token, parolaNoua } = req.body;

    if (!token || !String(token).trim()) {
      return res.status(400).json({ mesaj: 'Token-ul de resetare lipsește.' });
    }

    if (!parolaNoua || String(parolaNoua).length < 6) {
      return res.status(400).json({ mesaj: 'Parola nouă trebuie să conțină cel puțin 6 caractere.' });
    }

    const [utilizatori] = await pool.query(
      'SELECT id, email FROM utilizatori WHERE reset_token = ? AND reset_token_expira IS NOT NULL AND reset_token_expira > NOW() LIMIT 1',
      [String(token).trim()]
    );

    if (utilizatori.length === 0) {
      return res.status(400).json({
        mesaj: 'Link-ul de resetare este invalid sau a expirat. Te rugăm să soliciți unul nou.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const parola_hash = await bcrypt.hash(String(parolaNoua), salt);

    await pool.query(
      'UPDATE utilizatori SET parola_hash = ?, reset_token = NULL, reset_token_expira = NULL WHERE id = ?',
      [parola_hash, utilizatori[0].id]
    );

    return res.json({
      mesaj: 'Parola a fost resetată cu succes! Te poți autentifica acum cu noua parolă.'
    });
  } catch (err) {
    console.error('Eroare la reset-password:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la resetarea parolei.' });
  }
});

module.exports = router;
