const router = require('express').Router();
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/reports/burndown/:sprintId
router.get('/burndown/:sprintId', async (req, res) => {
  try {
    const { sprintId } = req.params;
    const [sprintRows] = await db.execute('SELECT * FROM sprints WHERE id = ?', [sprintId]);
    if (!sprintRows.length) return res.status(404).json({ error: 'Sprint not found' });
    const sprint = sprintRows[0];

    // 1. Get all issues assigned to this sprint
    const [issues] = await db.execute(`
      SELECT id, original_estimate, remaining_estimate, status
      FROM issues WHERE sprint_id = ?
    `, [sprintId]);

    // 2. Get all work logs for these issues within the sprint timeframe
    const [workLogs] = await db.execute(`
      SELECT wl.issue_id, wl.time_spent, wl.created_at
      FROM work_logs wl
      JOIN issues i ON i.id = wl.issue_id
      WHERE i.sprint_id = ?
      ORDER BY wl.created_at ASC
    `, [sprintId]);

    // Calculate dates
    const start = new Date(sprint.start_date || sprint.created_at);
    const end = new Date(sprint.end_date || new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000));
    const totalDays = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
    
    const dayLabels = [];
    const idealData = [];
    const actualData = [];
    
    let totalInitialEstimate = issues.reduce((sum, i) => sum + (i.original_estimate || 0), 0);
    let currentActualRemaining = totalInitialEstimate;

    for (let i = 0; i <= totalDays; i++) {
        const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
        dayLabels.push(d.toLocaleDateString());
        
        // Ideal: Linear decline
        idealData.push(Math.max(0, totalInitialEstimate - (totalInitialEstimate / totalDays) * i));

        // Actual: Start with initial, then subtract work recorded before this date
        // Note: For a true burndown, we'd also need to handle scope creep (issues added/removed).
        // For simplicity, we assume fixed scope.
        if (i === 0) {
            actualData.push(totalInitialEstimate);
        } else {
            // Find logs for this day
            const logsBefore = workLogs.filter(wl => new Date(wl.created_at) <= d);
            const spentBefore = logsBefore.reduce((sum, wl) => sum + wl.time_spent, 0);
            actualData.push(Math.max(0, totalInitialEstimate - spentBefore));
        }
    }

    res.json({
      sprint,
      labels: dayLabels,
      ideal: idealData,
      actual: actualData,
      stats: {
        total_estimate: totalInitialEstimate,
        total_spent: workLogs.reduce((sum, wl) => sum + wl.time_spent, 0),
        issue_count: issues.length
      }
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/reports/velocity/:projectId
router.get('/velocity/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    
    // Get last 5 completed sprints for this project
    const [sprints] = await db.execute(`
      SELECT s.id, s.name, s.end_date
      FROM sprints s
      WHERE s.project_id = ? AND s.status = 'COMPLETED'
      ORDER BY s.end_date DESC LIMIT 5
    `, [projectId]);

    const velocityData = [];
    for (const s of sprints) {
        // Sum estimates of DONE issues in this sprint
        // Note: We need to check if the status is actually 'DONE' via status_is_done
        const [doneSum] = await db.execute(`
            SELECT SUM(i.original_estimate) as completed_effort
            FROM issues i
            JOIN issue_statuses st ON st.project_id = i.project_id AND st.key_code = i.status
            WHERE i.sprint_id = ? AND st.is_done = 1
        `, [s.id]);

        const [plannedSum] = await db.execute(`
            SELECT SUM(i.original_estimate) as planned_effort
            FROM issues i
            WHERE i.sprint_id = ?
        `, [s.id]);

        velocityData.push({
            sprint_name: s.name,
            planned: plannedSum[0].planned_effort || 0,
            completed: doneSum[0].completed_effort || 0
        });
    }

    res.json({ velocity: velocityData.reverse() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
