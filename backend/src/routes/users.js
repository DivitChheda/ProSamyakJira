// backend/src/routes/users.js
const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

// GET /api/users — list all users
router.get('/', async (req, res) => {
  try {
    // Admin can see everyone; normal members only see users from projects they belong to.
    let users;
    if (req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN') {
      const rows = await db.execute(
        'SELECT id,name,email,role,position,color,is_active,created_at FROM users ORDER BY created_at ASC'
      );
      users = rows[0];
    } else {
      const rows = await db.execute(
        `
        SELECT DISTINCT u.id,u.name,u.email,u.role,u.position,u.color,u.is_active,u.created_at
        FROM users u
        JOIN project_members pm2 ON pm2.user_id = u.id
        JOIN project_members pm1 ON pm1.project_id = pm2.project_id AND pm1.user_id = ?
        ORDER BY u.created_at ASC
        `,
        [req.user.id]
      );
      users = rows[0];
    }
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// POST /api/users — Super Admin only
router.post('/', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { name, email, password, role = 'SUPER_ADMIN', position, project_ids = [] } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password required' });
  }
  if (!Array.isArray(project_ids) || project_ids.length === 0) {
    return res.status(400).json({ error: 'project_ids is required (admin chooses projects)' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password min 6 chars' });
  }
  try {
    const [ex] = await db.execute('SELECT id FROM users WHERE email=?', [email.toLowerCase()]);
    if (ex.length) return res.status(409).json({ error: 'Email already exists' });

    const colors = ['#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444','#06b6d4','#ec4899'];
    const [countRes] = await db.execute('SELECT COUNT(*) as c FROM users');
    const color = colors[countRes[0].c % colors.length];

    const hash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    await db.execute(
      'INSERT INTO users (id,name,email,password,role,position,color) VALUES (?,?,?,?,?,?,?)',
      [id, name.trim(), email.toLowerCase(), hash, role, position || null, color]
    );

    // Add to selected projects only
    for (const pid of project_ids) {
      // Ensure admin has access to invite into that project
      const [pmRows] = await db.execute(
        'SELECT 1 FROM project_members WHERE project_id=? AND user_id=? LIMIT 1',
        [pid, req.user.id]
      );
      if (!pmRows.length) continue;

      await db.execute(
        'INSERT IGNORE INTO project_members (project_id,user_id,role) VALUES (?,?,?)',
        [pid, id, role]
      );
    }

    const [rows] = await db.execute(
      'SELECT id,name,email,role,color,created_at FROM users WHERE id=?', [id]
    );
    res.status(201).json({ user: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add user' });
  }
});

// GET /api/users/:id — Super Admin only
router.get('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id,name,email,role,position,color,is_active,created_at FROM users WHERE id=?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// GET /api/users/:id/projects — Super Admin only
router.get('/:id/projects', requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT project_id, role FROM project_members WHERE user_id=?',
      [req.params.id]
    );
    res.json({ projects: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// PATCH /api/users/:id/role — change user role (Super Admin only)
router.patch('/:id/role', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { role } = req.body;
  const validRoles = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'DEVELOPER', 'TESTER', 'STANDARD'];
  if (!validRoles.includes(role)) return res.status(400).json({ error: 'Invalid role' });
  
  try {
    await db.execute('UPDATE users SET role=? WHERE id=?', [role, req.params.id]);
    res.json({ message: 'User role updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// PATCH /api/users/:id/projects — update project assignments (Super Admin only)
router.patch('/:id/projects', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { project_ids } = req.body; // Array of { project_id, role }
  if (!Array.isArray(project_ids)) return res.status(400).json({ error: 'project_ids array required' });

  try {
    // Start transaction for atomic update
    await db.execute('DELETE FROM project_members WHERE user_id=?', [req.params.id]);
    for (const p of project_ids) {
      await db.execute(
        'INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
        [p.project_id, req.params.id, p.role || 'USER']
      );
    }
    res.json({ message: 'Project assignments updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update project assignments' });
  }
});

// PATCH /api/users/:id/status — toggle active/deactive (Super Admin only)
router.patch('/:id/status', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { is_active } = req.body;
  if (is_active === undefined) return res.status(400).json({ error: 'is_active field required' });
  
  try {
    await db.execute('UPDATE users SET is_active=? WHERE id=?', [is_active ? 1 : 0, req.params.id]);
    res.json({ message: `User ${is_active ? 'activated' : 'deactivated'} successfully` });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// PATCH /api/users/:id/password — change password (Super Admin or Self)
router.patch('/:id/password', async (req, res) => {
  if (req.user.role !== 'SUPER_ADMIN' && req.user.id !== req.params.id) {
    return res.status(403).json({ error: 'Access denied' });
  }
  const { password } = req.body;
  if (!password || password.length < 6) return res.status(400).json({ error: 'Password min 6 chars' });

  try {
    const hash = await bcrypt.hash(password, 10);
    await db.execute('UPDATE users SET password=? WHERE id=?', [hash, req.params.id]);
    
    // Log history
    await db.execute(
      'INSERT INTO password_history (user_id, changed_by, password_preview) VALUES (?, ?, ?)',
      [req.params.id, req.user.id, password.substring(0, 2) + '***']
    );

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// GET /api/users/:id/password-history
router.get('/:id/password-history', requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT ph.*, u.name as changed_by_name 
       FROM password_history ph 
       JOIN users u ON u.id = ph.changed_by 
       WHERE ph.user_id = ? 
       ORDER BY ph.changed_at DESC`,
      [req.params.id]
    );
    res.json({ history: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// DELETE /api/users/:id (Super Admin only)
router.delete('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete yourself' });
  }
  try {
    await db.execute('DELETE FROM users WHERE id=?', [req.params.id]);
    res.json({ message: 'User removed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove user' });
  }
});

module.exports = router;
