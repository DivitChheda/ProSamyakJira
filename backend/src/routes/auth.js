// backend/src/routes/auth.js
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const supabase = require('../config/supabase');
const { authenticate, requireRole } = require('../middleware/auth');

// POST /api/auth/register - DISABLED (Admin managed)
router.post('/register', async (req, res) => {
  return res.status(403).json({ error: 'Public registration is disabled. Please contact an administrator.' });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const userEmail = email.toLowerCase();
    
    // Domain restriction check
    if (!userEmail.endsWith('@esamyak.in')) {
      return res.status(403).json({ error: 'Access restricted to @esamyak.in domain only' });
    }

    const [rows] = await db.execute(
      'SELECT id,name,email,password,role,color,is_active FROM users WHERE email=?',
      [userEmail]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = rows[0];
    
    if (user.is_active === 0) {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact an administrator.' });
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    const { password: _pw, ...userSafe } = user;

    // 2FA Temporarily Disabled (Bypass Supabase OTP)
    /*
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: userEmail,
      options: {
        shouldCreateUser: true
      }
    });

    if (otpErr) {
      console.error('Supabase OTP Error:', otpErr);
      return res.status(500).json({ error: 'Failed to send verification code. ' + otpErr.message });
    }

    res.json({ 
      mfaRequired: true, 
      email: userEmail,
      message: 'A verification code has been sent to your @esamyak.in email'
    });
    */

    // Instant Login
    res.json({ 
      token, 
      user: userSafe,
      message: 'Logged in successfully'
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/verify-2fa
router.post('/verify-2fa', async (req, res) => {
  const { email, token: otpToken } = req.body;
  if (!email || !otpToken) {
    return res.status(400).json({ error: 'Email and verification code are required' });
  }

  try {
    // 1. Verify OTP with Supabase
    const { data: sbData, error: sbError } = await supabase.auth.verifyOtp({
      email,
      token: otpToken,
      type: 'email'
    });

    if (sbError) {
      return res.status(401).json({ error: 'Invalid or expired verification code' });
    }

    // 2. Fetch user from local DB to issue our JWT
    const [rows] = await db.execute(
      'SELECT id,name,email,role,color FROM users WHERE email=?',
      [email.toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found in local database' });
    }

    const user = rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({ token, user });
  } catch (err) {
    console.error('MFA Verify Error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id,name,email,role,color,created_at FROM users WHERE id=?',
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

module.exports = router;
