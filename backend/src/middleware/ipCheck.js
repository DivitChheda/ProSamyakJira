// backend/src/middleware/ipCheck.js
const db = require('../config/db');

const ipCheck = async (req, res, next) => {
  // Skip IP check for health endpoint and auth routes
  if (req.path.startsWith('/api/health') || req.path.startsWith('/api/auth')) {
    return next();
  }

  // If user is authenticated
  if (req.user) {
    // Allow admins full access
    if (req.user.role === 'ADMIN') {
      return next();
    }

    // For other users, check if their IP is allowed
    try {
      const clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || '127.0.0.1';
      // Remove IPv6 prefix if present
      const cleanIP = clientIP.replace(/^::ffff:/, '');

      const [rows] = await db.execute('SELECT 1 FROM allowed_ips WHERE user_id=? AND ip_address=? LIMIT 1', [req.user.id, cleanIP]);
      if (rows.length === 0) {
        return res.status(403).json({
          error: 'Access denied: Your IP address is not authorized for remote access. Please contact your administrator to add your IP address.',
          your_ip: cleanIP
        });
      }
    } catch (err) {
      console.error('IP check error:', err);
      return res.status(500).json({ error: 'Server error during IP verification' });
    }
  }

  next();
};

module.exports = ipCheck;