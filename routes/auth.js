const express = require('express');
const bcrypt = require('bcryptjs');
const { queryOne } = require('../lib/db');
const { generateToken, authMiddleware } = require('../lib/auth');
const { validate } = require('../lib/validate');

const router = express.Router();

// POST /api/login
router.post('/login', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      email: 'required|email',
      password: 'required',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const { email, password } = req.body;

    const user = await queryOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ message: 'Email atau password salah.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ message: 'Email atau password salah.' });
    }

    const token = generateToken(user);

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
      token,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/logout
router.post('/logout', authMiddleware, async (req, res) => {
  // JWT is stateless; frontend clears token. Just return success.
  return res.json({ message: 'Logged out successfully.' });
});

// GET /api/me
router.get('/me', authMiddleware, async (req, res) => {
  return res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role,
    phone: req.user.phone,
  });
});

module.exports = router;
