// backend/src/index.js
// Serverul principal Node.js Express pentru API RentCam
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/auth');
const echipamenteRoutes = require('./routes/echipamente');
const rezervariRoutes = require('./routes/rezervari');
const adminRoutes = require('./routes/admin');
const operatorRoutes = require('./routes/operator');
const { ensureBucketExists } = require('./services/s3Storage');
const { pornesteLateFeeJob } = require('./services/lateFeeJob');

const app = express();
const PORT = process.env.PORT || 5000;

// Protecție anteturi HTTP prin Helmet (securitate producție)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Configurare CORS pentru frontend citind proces.env.CORS_ORIGIN
const corsOrigin = process.env.CORS_ORIGIN || '*';
app.use(cors({
  origin: corsOrigin === '*' ? '*' : corsOrigin.split(','),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Rute API
app.use('/api/auth', authRoutes);
app.use('/api/echipamente', echipamenteRoutes);
app.use('/api/rezervari', rezervariRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/operator', operatorRoutes);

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

  // Pornire job automat verificare întârzieri și penalizări (la fiecare 15 minute)
  try {
    pornesteLateFeeJob(15);
  } catch (jobErr) {
    console.error('Eroare la pornirea late fee job:', jobErr.message);
  }
});
