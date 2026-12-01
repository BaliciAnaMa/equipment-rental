// backend/src/middleware/auth.js
// Middleware pentru verificare token JWT și validare stare cont în DB
const jwt = require('jsonwebtoken');
const pool = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'rentcam_secret_jwt_cheie_sigura_2026';

async function verificaToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ mesaj: 'Lipsește header-ul de autorizare' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ mesaj: 'Format token invalid. Folosește Bearer <token>' });
  }

  const token = parts[1];

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ mesaj: 'Token expirat sau invalid' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, email, rol, aprobat FROM utilizatori WHERE id = ? LIMIT 1',
      [payload.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({ mesaj: 'Contul asociat acestui token nu mai există.' });
    }

    const userDb = rows[0];
    if (Number(userDb.aprobat) === 0) {
      return res.status(403).json({
        mesaj: 'Contul tău intern (@rentcam.ro) așteaptă aprobarea sau are accesul revocat.'
      });
    }

    req.utilizator = {
      ...payload,
      id: userDb.id,
      email: userDb.email,
      rol: userDb.rol,
      aprobat: Number(userDb.aprobat)
    };
    return next();
  } catch (err) {
    console.error('Eroare la verificarea utilizatorului în middleware auth:', err);
    return res.status(500).json({ mesaj: 'Eroare internă la verificarea sesiunii.' });
  }
}

module.exports = {
  verificaToken,
  JWT_SECRET
};
