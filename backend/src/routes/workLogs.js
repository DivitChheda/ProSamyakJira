const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

// GET /api/work-logs/issue/:issueId
router.get('/issue/:issueId', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT wl.*, u.name as user_name, u.color as user_color
      FROM work_logs wl
      JOIN users u ON u.id = wl.user_id
      WHERE wl.issue_id = ?
      ORDER BY wl.created_at DESC
    `, [req.params.issueId]);
    res.json({ work_logs: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/work-logs - Allowed for most roles
router.post('/', requireRole('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'DEVELOPER', 'TESTER'), async (req, res) => {
  const { issue_id, time_spent, remaining_estimate, comment, description } = req.body;
  const finalComment = comment || description || '';
  
  if (!issue_id || !time_spent) return res.status(400).json({ error: 'issue_id and time_spent required' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const id = uuidv4();
    const ts = parseFloat(time_spent) || 0;

    // 1. Insert work log
    await conn.execute(
      'INSERT INTO work_logs (id, issue_id, user_id, time_spent, comment) VALUES (?, ?, ?, ?, ?)',
      [id, issue_id, req.user.id, ts, finalComment]
    );

    // 2. Update issue totals
    // If user provided a new remaining_estimate, use it. Otherwise, deduct from current.
    if (remaining_estimate !== undefined) {
      await conn.execute(
        'UPDATE issues SET time_spent = time_spent + ?, remaining_estimate = ? WHERE id = ?',
        [ts, parseFloat(remaining_estimate) || 0, issue_id]
      );
    } else {
      await conn.execute(
        'UPDATE issues SET time_spent = time_spent + ?, remaining_estimate = GREATEST(0, remaining_estimate - ?) WHERE id = ?',
        [ts, ts, issue_id]
      );
    }

    await conn.commit();
    res.json({ success: true, id });
  } catch (e) {
    await conn.rollback();
    res.status(500).json({ error: e.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
