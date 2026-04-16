// backend/src/middleware/auth.js
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Verify JWT token on protected routes
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, email, role, name }

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired, please login again' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Role guard factory
function requireRole(...roles) {
  return (req, res, next) => {
    // SUPER_ADMIN always has full access
    if (req.user?.role === 'SUPER_ADMIN') {
      return next();
    }
    
    console.log(`[Auth] User: ${req.user?.name}, Role: ${req.user?.role}, Required: ${roles}`);

    
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}` });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
