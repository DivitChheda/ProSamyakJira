// backend/src/routes/sprints.js
const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

// GET /api/sprints?project_id=xxx
router.get('/', async (req, res) => {
  try {
    const { project_id } = req.query;
    const isSuperOrAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    let sql = `
      SELECT s.*,
        COUNT(DISTINCT i.id) AS issue_count,
        SUM(CASE WHEN st.is_done=1 THEN 1 ELSE 0 END) AS done_count
      FROM sprints s
      JOIN projects p ON p.id = s.project_id
    `;
    const params = [];
    if (!isSuperOrAdmin) {
      sql += ' JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?';
      params.push(req.user.id);
    }
    sql += `
      LEFT JOIN issues i ON i.sprint_id = s.id
      LEFT JOIN issue_statuses st
        ON st.project_id = i.project_id AND st.key_code = i.status
      WHERE 1=1
    `;
    if (project_id) { sql += ' AND s.project_id=?'; params.push(project_id); }
    sql += ' GROUP BY s.id ORDER BY s.created_at DESC';

    const [sprints] = await db.execute(sql, params);
    res.json({ sprints });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch sprints' });
  }
});

// POST /api/sprints
router.post('/', requireRole('ADMIN'), async (req, res) => {
  const { name, goal, project_id, start_date, end_date } = req.body;
  if (!name || !project_id) return res.status(400).json({ error: 'Name and project required' });

  try {
    const [pmRows] = await db.execute(
      'SELECT 1 FROM project_members WHERE project_id=? AND user_id=? LIMIT 1',
      [project_id, req.user.id]
    );
    if (!pmRows.length) return res.status(403).json({ error: 'Access denied to this project' });

    const id = uuidv4();
    await db.execute(
      'INSERT INTO sprints (id,name,goal,project_id,start_date,end_date) VALUES (?,?,?,?,?,?)',
      [id, name.trim(), goal||'', project_id, start_date||null, end_date||null]
    );
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'created sprint', 'sprint', id, name, req.user.id]
    );
    const [rows] = await db.execute('SELECT * FROM sprints WHERE id=?', [id]);
    res.status(201).json({ sprint: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create sprint' });
  }
});

// PATCH /api/sprints/:id/start
router.patch('/:id/start', requireRole('ADMIN'), async (req, res) => {
  try {
    const [spRows] = await db.execute(
      `SELECT s.id
       FROM sprints s
       JOIN project_members pm ON pm.project_id=s.project_id AND pm.user_id=?
       WHERE s.id=?
       LIMIT 1`,
      [req.user.id, req.params.id]
    );
    if (!spRows.length) return res.status(404).json({ error: 'Sprint not found' });

    const [existing] = await db.execute(
      'SELECT id FROM sprints WHERE id=?', [req.params.id]
    );
    if (!existing.length) return res.status(404).json({ error: 'Sprint not found' });

    await db.execute(
      'UPDATE sprints SET status="ACTIVE", start_date=CURDATE() WHERE id=?',
      [req.params.id]
    );
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'started sprint', 'sprint', req.params.id, 'sprint', req.user.id]
    );
    const [rows] = await db.execute('SELECT * FROM sprints WHERE id=?', [req.params.id]);
    res.json({ sprint: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to start sprint' });
  }
});

// PATCH /api/sprints/:id/complete
router.patch('/:id/complete', requireRole('ADMIN'), async (req, res) => {
  try {
    const [spRows] = await db.execute(
      `SELECT s.id
       FROM sprints s
       JOIN project_members pm ON pm.project_id=s.project_id AND pm.user_id=?
       WHERE s.id=?
       LIMIT 1`,
      [req.user.id, req.params.id]
    );
    if (!spRows.length) return res.status(404).json({ error: 'Sprint not found' });

    // Move incomplete issues back to backlog
    await db.execute(
      `UPDATE issues i
       JOIN issue_statuses st
         ON st.project_id = i.project_id AND st.key_code = i.status
       SET i.sprint_id=NULL
       WHERE i.sprint_id=? AND st.is_done=0`,
      [req.params.id]
    );
    await db.execute(
      'UPDATE sprints SET status="COMPLETED", end_date=CURDATE() WHERE id=?',
      [req.params.id]
    );
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'completed sprint', 'sprint', req.params.id, 'sprint', req.user.id]
    );
    const [rows] = await db.execute('SELECT * FROM sprints WHERE id=?', [req.params.id]);
    res.json({ sprint: rows[0], message: 'Sprint completed. Incomplete issues moved to backlog.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to complete sprint' });
  }
});

// DELETE /api/sprints/:id
router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  try {
    const [spRows] = await db.execute(
      `SELECT s.id
       FROM sprints s
       JOIN project_members pm ON pm.project_id=s.project_id AND pm.user_id=?
       WHERE s.id=?
       LIMIT 1`,
      [req.user.id, req.params.id]
    );
    if (!spRows.length) return res.status(404).json({ error: 'Sprint not found' });

    await db.execute('UPDATE issues SET sprint_id=NULL WHERE sprint_id=?', [req.params.id]);
    await db.execute('DELETE FROM sprints WHERE id=?', [req.params.id]);
    res.json({ message: 'Sprint deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete sprint' });
  }
});

module.exports = router;
