const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
const db = require('./config/db');
const authRoutes = require('./routes/auth');
const coreRoutes = require('./routes/core');
const phase2Routes = require('./routes/phase2');
const { runNotificationChecks } = require('./services/notifications');

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'flexgym-local-development-secret-change-before-deployment';
  console.warn('JWT_SECRET is not set. Using a local development key; set it in backend/.env before deployment.');
}

const app = express();
const allowedOrigins = new Set([
  process.env.CLIENT_URL || 'http://localhost:5173',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);

app.use(helmet());
app.use(cors({ origin(origin, callback) {
  if (!origin || allowedOrigins.has(origin)) return callback(null, true);
  return callback(new Error('This website origin is not allowed by the API.'));
} }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', api: 'running', database: 'connected' });
  } catch (error) {
    console.error('Database health check failed:', error.message);
    res.status(503).json({
      status: 'error',
      api: 'running',
      database: 'disconnected',
      message: 'MySQL is not connected. Start MySQL and check backend/.env credentials.'
    });
  }
});

app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }), authRoutes);
app.use('/api', coreRoutes);
app.use('/api', phase2Routes);
app.use((err, req, res, next) => {
  console.error('API error:', err.message);
  res.status(500).json({ message: 'Server error. Check the backend terminal for details.' });
});

cron.schedule('0 8 * * *', () => runNotificationChecks().catch((error) => console.error('Notification check:', error.message)));
cron.schedule('*/30 * * * *', () => runNotificationChecks().catch((error) => console.error('Notification check:', error.message)));

const port = Number(process.env.PORT || 5000);
app.listen(port, async () => {
  console.log(`Gym API running at http://localhost:${port}`);
  try {
    await db.query('SELECT 1');
    console.log('MySQL database connected.');
    await runNotificationChecks();
    console.log('Notification checks completed.');
  } catch (error) {
    console.error('MySQL connection failed:', error.message);
    console.error('The API is running, but login and registration need MySQL. Check database/database.sql and backend/.env.');
  }
});
