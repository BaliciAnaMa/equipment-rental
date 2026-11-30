// backend/src/index.js
// Serverul principal Node.js Express pentru API RentCam
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const echipamenteRoutes = require('./routes/echipamente');
const rezervariRoutes = require('./routes/rezervari');
const adminRoutes = require('./routes/admin');
const { ensureBucketExists } = require('./services/s3Storage');

const app = express();
const PORT = process.env.PORT || 5000;

// Configurare CORS pentru frontend
app.use(cors({
  origin: '*', // Permite accesul de la frontend Vite dev server (localhost:5173 / localhost:3000 etc.)
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Rute API
app.use('/api/auth', authRoutes);
app.use('/api/echipamente', echipamenteRoutes);
app.use('/api/rezervari', rezervariRoutes);
app.use('/api/admin', adminRoutes);

// Endpoint de sănătate
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Pornire server
app.listen(PORT, async () => {
  console.log(`RentCam Backend API rulează pe http://localhost:${PORT}`);
  // Asigură inițializarea bucket-ului S3 și politica de acces la pornire
  try {
    await ensureBucketExists();
  } catch (err) {
    console.error('Eroare la inițializarea S3 la startup:', err.message);
  }
});
