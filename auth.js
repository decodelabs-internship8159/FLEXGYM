const jwt = require('jsonwebtoken');
const db = require('../config/db');

async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ message: 'Please log in.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await db.query('SELECT id,name,email,role,is_active FROM users WHERE id=?', [payload.id]);
    if (!rows.length || !rows[0].is_active) return res.status(401).json({ message: 'Account unavailable.' });
    req.user = rows[0]; next();
  } catch { return res.status(401).json({ message: 'Session expired. Please log in again.' }); }
}
const allow = (...roles) => (req,res,next) => roles.includes(req.user.role)
  ? next() : res.status(403).json({ message: 'You do not have permission for this action.' });
module.exports = { auth, allow };
