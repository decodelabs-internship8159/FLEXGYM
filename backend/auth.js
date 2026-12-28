const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { auth } = require('../middleware/auth');

function createToken(user) {
  const secret = process.env.JWT_SECRET || 'flexgym-local-development-secret-change-before-deployment';
  return jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: '12h' });
}

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });

    const [rows] = await db.query('SELECT * FROM users WHERE email=? AND is_active=1', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ message: 'Invalid email or password. Check your details or run the seed command for demo accounts.' });
    }

    const user = rows[0];
    res.json({ token: createToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(503).json({ message: 'Login could not connect to MySQL. Start MySQL and check backend/.env.' });
  }
});

router.post('/register', async (req, res) => {
  let connection;
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const phone = String(req.body.phone || '').trim();

    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({ message: 'Enter your name, email and a password with at least 8 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.(com|edu)$/.test(email)) {
      return res.status(400).json({ message: 'Use a valid email address ending in .com or .edu to register.' });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await connection.query(
      "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'member')",
      [name, email, passwordHash]
    );
    await connection.query(
      'INSERT INTO members(user_id,phone,joined_on) VALUES(?,?,CURDATE())',
      [result.insertId, phone || null]
    );
    await connection.commit();

    const user = { id: result.insertId, name, email, role: 'member' };
    res.status(201).json({ token: createToken(user), user });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (_) { /* transaction may not have started */ }
    }
    console.error('Registration error:', error.message);
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'This email is already registered. Please sign in instead.' });
    if (error.code === 'ECONNREFUSED' || error.code === 'ER_ACCESS_DENIED_ERROR' || error.code === 'ER_BAD_DB_ERROR') {
      return res.status(503).json({ message: 'Cannot connect to the gym database. Start MySQL and check backend/.env.' });
    }
    res.status(500).json({ message: 'Registration failed. Check the backend terminal for the exact database error.' });
  } finally {
    if (connection) connection.release();
  }
});

router.get('/me', auth, (req, res) => res.json({ user: req.user }));
module.exports = router;
