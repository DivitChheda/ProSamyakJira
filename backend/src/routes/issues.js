// backend/src/routes/issues.js
const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireProjectPermission } = require('../middleware/rbac');

router.use(authenticate);

// Helper: fetch full issue with labels, assignee, reporter
async function getFullIssue(id, userId, userRole) {
  const isSuperOrAdmin = userRole === 'SUPER_ADMIN' || userRole === 'ADMIN';
  let sql = `
    SELECT
      i.*,
      p.name  AS project_name, p.key_code AS project_key, p.color AS project_color,
      a.name  AS assignee_name,  a.color AS assignee_color,
      r.name  AS reporter_name,  r.color AS reporter_color,
      ut.name AS unit_tester_name, ut.color AS unit_tester_color,
      ft.name AS final_tester_name, ft.color AS final_tester_color,
      ap.name AS approver_name, ap.color AS approver_color,
      s.name  AS sprint_name,
      e.name  AS epic_name,      e.color AS epic_color,
      sm.name AS sub_module_name,
      st.name AS status_name,
      st.color AS status_color,
      st.is_done AS status_is_done,
      i.original_estimate, i.remaining_estimate, i.time_spent
    FROM issues i
    LEFT JOIN projects p ON p.id = i.project_id
    LEFT JOIN users    a ON a.id = i.assignee_id
    LEFT JOIN users    r ON r.id = i.reporter_id
    LEFT JOIN users    ut ON ut.id = i.unit_tester_id
    LEFT JOIN users    ft ON ft.id = i.final_tester_id
    LEFT JOIN users    ap ON ap.id = i.approver_id
    LEFT JOIN sprints  s ON s.id = i.sprint_id
    LEFT JOIN epics    e ON e.id = i.epic_id
    LEFT JOIN sub_modules sm ON sm.id = i.sub_module_id
    LEFT JOIN issue_statuses st
      ON st.project_id = i.project_id AND st.key_code = i.status
  `;
  let params;
  if (isSuperOrAdmin) {
    sql += ' WHERE i.id = ?';
    params = [id];
  } else {
    sql += ' JOIN project_members pm ON pm.project_id = i.project_id AND pm.user_id = ? WHERE i.id = ?';
    params = [userId, id];
  }
  const [rows] = await db.execute(sql, params);

  if (!rows.length) return null;
  const issue = rows[0];

  // Fetch labels
  const [labels] = await db.execute(`
    SELECT l.id, l.name, l.color
    FROM issue_labels il
    JOIN labels l ON l.id = il.label_id
    WHERE il.issue_id = ?
  `, [id]);
  issue.labels = labels;

  // Fetch custom fields
  const [cfs] = await db.execute(`
    SELECT cf.id, cf.name, cf.type, icf.field_value AS value
    FROM issue_custom_fields icf
    JOIN custom_fields cf ON cf.id = icf.custom_field_id
    WHERE icf.issue_id = ?
  `, [id]);
  issue.custom_fields = cfs;

  return issue;
}

// GET /api/issues — with filters
router.get('/', async (req, res) => {
  try {
    const { project_id, sprint_id, epic_id, status, priority, type, assignee_id, search } = req.query;
    const isSuperOrAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';

    let sql = `
      SELECT
        i.*,
        p.name AS project_name, p.key_code AS project_key, p.color AS project_color,
        a.name AS assignee_name, a.color AS assignee_color,
        r.name AS reporter_name,
        ut.name AS unit_tester_name, ut.color AS unit_tester_color,
        ft.name AS final_tester_name, ft.color AS final_tester_color,
        ap.name AS approver_name, ap.color AS approver_color,
        e.name AS epic_name, e.color AS epic_color,
        sm.name AS sub_module_name,
        st.name AS status_name,
        st.color AS status_color,
        st.is_done AS status_is_done,
        i.original_estimate, i.remaining_estimate, i.time_spent
      FROM issues i
      LEFT JOIN projects p ON p.id = i.project_id
      LEFT JOIN users    a ON a.id = i.assignee_id
      LEFT JOIN users    r ON r.id = i.reporter_id
      LEFT JOIN users    ut ON ut.id = i.unit_tester_id
      LEFT JOIN users    ft ON ft.id = i.final_tester_id
      LEFT JOIN users    ap ON ap.id = i.approver_id
      LEFT JOIN sprints  s ON s.id = i.sprint_id
      LEFT JOIN epics    e ON e.id = i.epic_id
      LEFT JOIN sub_modules sm ON sm.id = i.sub_module_id
      LEFT JOIN issue_statuses st
        ON st.project_id = i.project_id AND st.key_code = i.status
    `;
    const params = [];
    if (!isSuperOrAdmin) {
      sql += ' JOIN project_members pm ON pm.project_id = i.project_id AND pm.user_id = ?';
      params.push(req.user.id);
    }
    sql += ' WHERE 1=1';

    if (project_id) {
      const ids = String(project_id).split(',').filter(Boolean);
      if (ids.length > 1) {
        const placeholders = ids.map(() => '?').join(',');
        sql += ` AND i.project_id IN (${placeholders})`;
        params.push(...ids);
      } else {
        sql += ' AND i.project_id = ?';
        params.push(ids[0]);
      }
    }
    if (sprint_id === 'null') { sql += ' AND i.sprint_id IS NULL'; }
    else if (sprint_id)       { sql += ' AND i.sprint_id = ?'; params.push(sprint_id); }
    if (epic_id === 'null')   { sql += ' AND i.epic_id IS NULL'; }
    else if (epic_id)         { sql += ' AND i.epic_id = ?'; params.push(epic_id); }
    if (status)      { sql += ' AND i.status = ?';     params.push(status); }
    if (priority)    { sql += ' AND i.priority = ?';   params.push(priority); }
    if (type)        { sql += ' AND i.type = ?';       params.push(type); }
    if (assignee_id) { sql += ' AND i.assignee_id = ?'; params.push(assignee_id); }
    if (search)      { sql += ' AND i.title LIKE ?';   params.push(`%${search}%`); }

    const { from_date, to_date } = req.query;
    if (from_date) {
      sql += ' AND i.created_at >= ?';
      params.push(from_date + ' 00:00:00');
    }
    if (to_date) {
      sql += ' AND i.created_at <= ?';
      params.push(to_date + ' 23:59:59');
    }

    // Table says Employees can view all issues in Assigned Projects
    // Removing the extra filter that restricted to specifically assigned issues


    sql += ' ORDER BY i.position ASC, i.created_at DESC LIMIT 200';

    const [issues] = await db.execute(sql, params);

    // Attach labels to each issue
    if (issues.length > 0) {
      const ids = issues.map(i => i.id);
      const placeholders = ids.map(() => '?').join(',');
      const [allLabels] = await db.execute(`
        SELECT il.issue_id, l.id, l.name, l.color
        FROM issue_labels il
        JOIN labels l ON l.id = il.label_id
        WHERE il.issue_id IN (${placeholders})
      `, ids);

      const labelMap = {};
      allLabels.forEach(l => {
        if (!labelMap[l.issue_id]) labelMap[l.issue_id] = [];
        labelMap[l.issue_id].push({ id: l.id, name: l.name, color: l.color });
      });
      issues.forEach(i => { i.labels = labelMap[i.id] || []; });
    }

    res.json({ issues, total: issues.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch issues' });
  }
});

// GET /api/issues/stats/summary
router.get('/stats/summary', async (req, res) => {
  try {
    const isSuperOrAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    let sql = `
      SELECT 
        COUNT(*) AS total,
        SUM(CASE WHEN LOWER(status) = 'todo' THEN 1 ELSE 0 END) AS todo,
        SUM(CASE WHEN LOWER(status) = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN LOWER(status) = 'done' THEN 1 ELSE 0 END) AS done,
        SUM(CASE WHEN LOWER(status) NOT IN ('todo','in_progress','done') THEN 1 ELSE 0 END) AS other,
        SUM(CASE WHEN priority = 'URGENT' THEN 1 ELSE 0 END) AS urgent,
        SUM(CASE WHEN priority = 'HIGH' THEN 1 ELSE 0 END) AS high,
        SUM(CASE WHEN priority = 'MEDIUM' THEN 1 ELSE 0 END) AS medium,
        SUM(CASE WHEN priority = 'LOW' THEN 1 ELSE 0 END) AS low
      FROM issues i
    `;
    let params = [];
    if (!isSuperOrAdmin) {
      sql += ' JOIN project_members pm ON pm.project_id = i.project_id WHERE pm.user_id = ?';
      params.push(req.user.id);
    }
    const [rows] = await db.execute(sql, params);
    
    const stats = rows[0] || {};
    res.json({
      total: stats.total || 0,
      open: stats.in_progress || 0,
      done: stats.done || 0,
      todo: stats.todo || 0,
      in_progress: stats.in_progress || 0,
      other: stats.other || 0,
      urgent: stats.urgent || 0,
      high: stats.high || 0,
      medium: stats.medium || 0,
      low: stats.low || 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// GET /api/issues/counts/summary
router.get('/counts/summary', async (req, res) => {
  try {
    const isSuperOrAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    let sql = `
      SELECT 
        COUNT(*) AS issues,
        SUM(CASE WHEN sprint_id IS NULL THEN 1 ELSE 0 END) AS backlog
      FROM issues i
    `;
    let params = [];
    if (!isSuperOrAdmin) {
      sql += ' JOIN project_members pm ON pm.project_id = i.project_id WHERE pm.user_id = ?';
      params.push(req.user.id);
    }
    const [rows] = await db.execute(sql, params);
    res.json(rows[0] || { issues: 0, backlog: 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch counts' });
  }
});

// GET /api/issues/:id
router.get('/:id', async (req, res) => {
  try {
    const issue = await getFullIssue(req.params.id, req.user.id, req.user.role);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });

    // Fetch comments
    const [comments] = await db.execute(`
      SELECT c.*, u.name AS author_name, u.color AS author_color
      FROM comments c
      JOIN users u ON u.id = c.author_id
      WHERE c.issue_id = ?
      ORDER BY c.created_at ASC
    `, [req.params.id]);
    issue.comments = comments;

    // Fetch activities
    const [activities] = await db.execute(`
      SELECT a.*, u.name AS user_name, u.color AS user_color
      FROM activities a
      JOIN users u ON u.id = a.user_id
      WHERE a.entity_id = ?
      ORDER BY a.created_at DESC LIMIT 20
    `, [req.params.id]);
    issue.activities = activities;

    res.json({ issue });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch issue' });
  }
});

// POST /api/issues
router.post('/', requireRole('ADMIN'), async (req, res) => {
  const { title, description, type='TASK', priority='MEDIUM', status='TODO',
          project_id, sprint_id, epic_id, sub_module_id, assignee_id, reporter_id, unit_tester_id, final_tester_id, approver_id, label_ids=[], custom_fields=[],
          original_estimate, story_points, due_date } = req.body;

  if (!title || !project_id) {
    return res.status(400).json({ error: 'Title and project are required' });
  }

  try {

    // Validate status key exists for this project
    const [stRows] = await db.execute(
      'SELECT key_code FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
      [project_id, status]
    );
    if (!stRows.length) return res.status(400).json({ error: 'Invalid status for this project' });

    // If sprint is provided, ensure it belongs to the project
    if (sprint_id) {
      const [spRows] = await db.execute(
        'SELECT id FROM sprints WHERE id=? AND project_id=? LIMIT 1',
        [sprint_id, project_id]
      );
      if (!spRows.length) return res.status(400).json({ error: 'Invalid sprint for this project' });
    }

    // If assignee provided, ensure assignee is in the project and ACTIVE
    if (assignee_id) {
      const [aRows] = await db.execute(
        `SELECT u.is_active FROM project_members pm 
         JOIN users u ON u.id = pm.user_id 
         WHERE pm.project_id=? AND pm.user_id=? LIMIT 1`,
        [project_id, assignee_id]
      );
      if (!aRows.length) return res.status(400).json({ error: 'Assignee must be a project member' });
      if (!aRows[0].is_active) return res.status(400).json({ error: 'Cannot assign to a deactivated user' });
    }

    // Helper to validate active member
    const validateActiveMember = async (userId) => {
        if (!userId) return true;
        const [u] = await db.execute('SELECT is_active FROM users WHERE id=? LIMIT 1', [userId]);
        return u.length > 0 && u[0].is_active;
    };

    if (!(await validateActiveMember(unit_tester_id))) return res.status(400).json({ error: 'Unit tester must be an active user' });
    if (!(await validateActiveMember(final_tester_id))) return res.status(400).json({ error: 'Final tester must be an active user' });
    if (!(await validateActiveMember(approver_id))) return res.status(400).json({ error: 'Approver must be an active user' });

    const id = uuidv4();
    const [maxPos] = await db.execute(
      'SELECT MAX(position) AS m FROM issues WHERE project_id=? AND status=?',
      [project_id, status || 'TODO']
    );
    const position = (maxPos[0].m || 0) + 100;
    const est = parseInt(original_estimate) || 0;
    const sp = parseInt(story_points) || 0;
    const due = due_date || null;

    const [[{max_num}]] = await db.execute(
      'SELECT COALESCE(MAX(issue_num), 0) AS max_num FROM issues WHERE project_id=?',
      [project_id]
    );
    const n = max_num + 1;

    await db.execute(
      `INSERT INTO issues (id,title,description,type,priority,status,project_id,sprint_id,epic_id,sub_module_id,assignee_id,unit_tester_id,final_tester_id,approver_id,reporter_id,position,original_estimate,remaining_estimate,issue_num,story_points,due_date)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, title.trim(), description||'', type||'TASK', priority||'MEDIUM', status||'TODO', project_id,
       sprint_id||null, epic_id||null, sub_module_id||null, assignee_id||null, unit_tester_id||null, final_tester_id||null, approver_id||null, reporter_id || req.user.id, position, est, est, n, sp, due]
    );

    // Attach labels
    for (const lid of label_ids) {
      const [lRows] = await db.execute(
        'SELECT 1 FROM labels WHERE id=? AND project_id=? LIMIT 1',
        [lid, project_id]
      );
      if (!lRows.length) continue;
      await db.execute(
        'INSERT IGNORE INTO issue_labels (issue_id,label_id) VALUES (?,?)', [id, lid]
      );
    }


    // Attach custom fields
    if (custom_fields && custom_fields.length > 0) {
      for (const cf of custom_fields) {
        if (!cf.custom_field_id || cf.value === undefined) continue;
        await db.execute(
          'INSERT INTO issue_custom_fields (issue_id, custom_field_id, field_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE field_value=?',
          [id, cf.custom_field_id, String(cf.value), String(cf.value)]
        );
      }
    }

    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'created issue', 'issue', id, title, req.user.id]
    );

    const issue = await getFullIssue(id, req.user.id, req.user.role);
    res.status(201).json({ issue });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create issue' });
  }
});

// PUT /api/issues/:id — ADMIN only (full update)
router.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const { 
    title, description, type, priority, status, sprint_id, epic_id, sub_module_id, assignee_id, unit_tester_id, final_tester_id, approver_id, label_ids, custom_fields,
    original_estimate, remaining_estimate, time_spent 
  } = req.body;
  try {
    const [issueRows] = await db.execute(
      `SELECT i.project_id
       FROM issues i
       JOIN project_members pm ON pm.project_id=i.project_id AND pm.user_id=?
       WHERE i.id=?`,
      [req.user.id, req.params.id]
    );
    if (!issueRows.length) return res.status(404).json({ error: 'Issue not found' });
    const projectId = issueRows[0].project_id;

    // If updating status, validate it for the issue project
    if (status !== undefined) {
      const [stRows] = await db.execute(
        'SELECT 1 FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
        [projectId, status]
      );
      if (!stRows.length) return res.status(400).json({ error: 'Invalid status for this project' });
    }

    // If updating sprint, ensure sprint belongs to the issue project
    if (sprint_id !== undefined && sprint_id) {
      const [spRows] = await db.execute(
        'SELECT 1 FROM sprints WHERE id=? AND project_id=? LIMIT 1',
        [sprint_id, projectId]
      );
      if (!spRows.length) return res.status(400).json({ error: 'Invalid sprint for this project' });
    }

    // If updating assignee, ensure assignee is in the issue project and ACTIVE
    if (assignee_id !== undefined && assignee_id) {
      const [aRows] = await db.execute(
        `SELECT u.is_active FROM project_members pm 
         JOIN users u ON u.id = pm.user_id 
         WHERE pm.project_id=? AND pm.user_id=? LIMIT 1`,
        [projectId, assignee_id]
      );
      if (!aRows.length) return res.status(400).json({ error: 'Assignee must be a project member' });
      if (!aRows[0].is_active) return res.status(400).json({ error: 'Cannot assign to a deactivated user' });
    }

    const validateActiveMember = async (userId) => {
        if (!userId) return true;
        const [u] = await db.execute('SELECT is_active FROM users WHERE id=? LIMIT 1', [userId]);
        return u.length > 0 && u[0].is_active;
    };

    if (unit_tester_id && !(await validateActiveMember(unit_tester_id))) return res.status(400).json({ error: 'Unit tester must be an active user' });
    if (final_tester_id && !(await validateActiveMember(final_tester_id))) return res.status(400).json({ error: 'Final tester must be an active user' });
    if (approver_id && !(await validateActiveMember(approver_id))) return res.status(400).json({ error: 'Approver must be an active user' });

    // Build dynamic update
    const fields = [];
    const vals = [];
    if (title !== undefined)       { fields.push('title=?');       vals.push(title); }
    if (description !== undefined) { fields.push('description=?'); vals.push(description); }
    if (type !== undefined)        { fields.push('type=?');        vals.push(type); }
    if (priority !== undefined)    { fields.push('priority=?');    vals.push(priority); }
    if (status !== undefined)      { fields.push('status=?');      vals.push(status); }
    if (sprint_id !== undefined)   { fields.push('sprint_id=?');   vals.push(sprint_id || null); }
    if (epic_id !== undefined)     { fields.push('epic_id=?');     vals.push(epic_id || null); }
    if (sub_module_id !== undefined) { fields.push('sub_module_id=?'); vals.push(sub_module_id || null); }
    if (assignee_id !== undefined) { fields.push('assignee_id=?'); vals.push(assignee_id || null); }

    if (unit_tester_id !== undefined) { fields.push('unit_tester_id=?'); vals.push(unit_tester_id || null); }
    if (final_tester_id !== undefined) { fields.push('final_tester_id=?'); vals.push(final_tester_id || null); }
    if (approver_id !== undefined) { fields.push('approver_id=?'); vals.push(approver_id || null); }
    if (original_estimate !== undefined) { fields.push('original_estimate=?'); vals.push(parseInt(original_estimate) || 0); }
    if (remaining_estimate !== undefined) { fields.push('remaining_estimate=?'); vals.push(parseInt(remaining_estimate) || 0); }
    if (time_spent !== undefined) { fields.push('time_spent=?'); vals.push(parseInt(time_spent) || 0); }
    if (req.body.story_points !== undefined) { fields.push('story_points=?'); vals.push(parseInt(req.body.story_points) || 0); }
    if (req.body.due_date !== undefined) { fields.push('due_date=?'); vals.push(req.body.due_date || null); }

    if (fields.length) {
      vals.push(req.params.id);
      await db.execute(`UPDATE issues SET ${fields.join(',')} WHERE id=?`, vals);
    }

    // Update labels
    if (label_ids !== undefined) {
      await db.execute('DELETE FROM issue_labels WHERE issue_id=?', [req.params.id]);
      for (const lid of label_ids) {
        const [lRows] = await db.execute(
          'SELECT 1 FROM labels WHERE id=? AND project_id=? LIMIT 1',
          [lid, projectId]
        );
        if (!lRows.length) continue;
        await db.execute(
          'INSERT IGNORE INTO issue_labels (issue_id,label_id) VALUES (?,?)',
          [req.params.id, lid]
        );
      }
    }

    // Update custom fields
    if (custom_fields !== undefined) {
      if (custom_fields.length === 0) {
        await db.execute('DELETE FROM issue_custom_fields WHERE issue_id=?', [req.params.id]);
      } else {
        // Find fields to delete
        const preservedIds = custom_fields.map(cf => cf.custom_field_id).filter(Boolean);
        if (preservedIds.length > 0) {
          const placeholders = preservedIds.map(() => '?').join(',');
          await db.execute(`DELETE FROM issue_custom_fields WHERE issue_id=? AND custom_field_id NOT IN (${placeholders})`, [req.params.id, ...preservedIds]);
        } else {
          await db.execute('DELETE FROM issue_custom_fields WHERE issue_id=?', [req.params.id]);
        }
        
        for (const cf of custom_fields) {
          if (!cf.custom_field_id || cf.value === undefined) continue;
          await db.execute(
            'INSERT INTO issue_custom_fields (issue_id, custom_field_id, field_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE field_value=?',
            [req.params.id, cf.custom_field_id, String(cf.value), String(cf.value)]
          );
        }
      }
    }

    // Log which field changed
    const changed = fields.map((f,i) => `${f.split('=')[0]}=${vals[i]}`).join(', ');
    if (changed) {
      await db.execute(
        'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
        [uuidv4(), `updated ${changed.split('=')[0]}`, 'issue', req.params.id, title||'issue', req.user.id]
      );
    }

    const issue = await getFullIssue(req.params.id, req.user.id, req.user.role);
    res.json({ issue });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update issue' });
  }
});

// PATCH /api/issues/:id/status — for Kanban drag
router.patch('/:id/status', async (req, res) => {
  const { status, position } = req.body;
  if (!status) return res.status(400).json({ error: 'Status required' });

  try {
    const [issueRows] = await db.execute(
      `SELECT i.project_id, i.title
       FROM issues i
       JOIN project_members pm ON pm.project_id=i.project_id AND pm.user_id=?
       WHERE i.id=?`,
      [req.user.id, req.params.id]
    );
    if (!issueRows.length) return res.status(404).json({ error: 'Issue not found' });
    const projectId = issueRows[0].project_id;

    // Validate status exists for this project
    const [stRows] = await db.execute(
      'SELECT 1 FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
      [projectId, status]
    );
    if (!stRows.length) return res.status(400).json({ error: 'Invalid status for this project' });

    await db.execute(
      'UPDATE issues SET status=?, position=COALESCE(?,position) WHERE id=?',
      [status, position || null, req.params.id]
    );

    const [titleRow] = await db.execute('SELECT title FROM issues WHERE id=?', [req.params.id]);
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), `moved to ${status.replace('_',' ')}`, 'issue', req.params.id, titleRow[0]?.title||'issue', req.user.id]
    );

    const issue = await getFullIssue(req.params.id, req.user.id, req.user.role);
    res.json({ issue });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// DELETE /api/issues/:id
router.delete('/:id', async (req, res) => {
  try {
    const [issueData] = await db.execute('SELECT project_id FROM issues WHERE id=?', [req.params.id]);
    if (!issueData.length) return res.status(404).json({ error: 'Issue not found' });
    const pid = issueData[0].project_id;

    // Manual check here because we don't have projectId in URL params for RBAC middleware easily without extra logic
    const { id: userId, role: globalRole } = req.user;
    if (globalRole !== 'SUPER_ADMIN') {
      const [pms] = await db.execute('SELECT role FROM project_members WHERE project_id=? AND user_id=?', [pid, userId]);
      if (!pms.length || pms[0].role !== 'ADMIN') {
        return res.status(403).json({ error: 'Only project admins can delete issues' });
      }
    }

    await db.execute('DELETE FROM issues WHERE id=?', [req.params.id]);
    res.json({ message: 'Issue deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete issue' });
  }
});

// ── Comments ──────────────────────────────────────────────────────

// POST /api/issues/:id/comments
router.post('/:id/comments', async (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'Comment content required' });

  try {
    const [issueRows] = await db.execute(
      `SELECT 1
       FROM issues i
       JOIN project_members pm ON pm.project_id=i.project_id AND pm.user_id=?
       WHERE i.id=? LIMIT 1`,
      [req.user.id, req.params.id]
    );
    if (!issueRows.length) return res.status(403).json({ error: 'Access denied' });

    const commentId = uuidv4();
    await db.execute(
      'INSERT INTO comments (id,content,issue_id,author_id) VALUES (?,?,?,?)',
      [commentId, content.trim(), req.params.id, req.user.id]
    );
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'commented on', 'issue', req.params.id, 'issue', req.user.id]
    );

    const [rows] = await db.execute(`
      SELECT c.*, u.name AS author_name, u.color AS author_color
      FROM comments c JOIN users u ON u.id=c.author_id WHERE c.id=?
    `, [commentId]);
    res.status(201).json({ comment: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// DELETE /api/issues/:id/comments/:commentId
router.delete('/:id/comments/:commentId', async (req, res) => {
  try {
    const [issueRows] = await db.execute(
      `SELECT 1
       FROM issues i
       JOIN project_members pm ON pm.project_id=i.project_id AND pm.user_id=?
       WHERE i.id=? LIMIT 1`,
      [req.user.id, req.params.id]
    );
    if (!issueRows.length) return res.status(403).json({ error: 'Access denied' });

    await db.execute(
      'DELETE FROM comments WHERE id=? AND author_id=? AND issue_id=?',
      [req.params.commentId, req.user.id, req.params.id]
    );
    res.json({ message: 'Comment deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete comment' });
  }
});

module.exports = router;
