// backend/src/routes/activity.js
const router = require('express').Router();
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/activity — recent activity feed
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const [activities] = await db.execute(`
      SELECT a.*, u.name AS user_name, u.color AS user_color
      FROM activities a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN issues i ON a.entity_type='issue' AND i.id = a.entity_id
      LEFT JOIN sprints s ON a.entity_type='sprint' AND s.id = a.entity_id
      LEFT JOIN projects p ON a.entity_type='project' AND p.id = a.entity_id
      WHERE (
        (a.entity_type='issue'   AND EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=i.project_id AND pm.user_id=?))
        OR
        (a.entity_type='sprint'  AND EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=s.project_id AND pm.user_id=?))
        OR
        (a.entity_type='project' AND EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id=p.id AND pm.user_id=?))
      )
      ORDER BY a.created_at DESC
      LIMIT ${limit}
    `, [req.user.id, req.user.id, req.user.id]);
    res.json({ activities });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

module.exports = router;
