const express = require('express');
const cors = require('cors');

// Load .env in development (Vercel sets env vars in production)
if (process.env.NODE_ENV !== 'production') {
  try {
    const fs = require('fs');
    const path = require('path');
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      for (const line of envContent.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.substring(0, eqIdx).trim();
        const value = trimmed.substring(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    }
  } catch (e) {
    // ignore
  }
}

const authRoutes = require('../routes/auth');
const employeeRoutes = require('../routes/employee');
const bossRoutes = require('../routes/boss');

const app = express();

// CORS - allow all origins (matches Laravel cors config)
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
}));

// Parse JSON bodies (with 10mb limit for base64 photos)
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api', (req, res) => {
  res.json({ message: 'Absensi API is running.', status: 'ok' });
});

// Mount routes
app.use('/api', authRoutes);
app.use('/api/employee', employeeRoutes);
app.use('/api/boss', bossRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found.' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ message: 'Internal server error.' });
});

// For local development
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Absensi API running on http://localhost:${PORT}`);
  });
}

// Export for Vercel serverless
module.exports = app;
