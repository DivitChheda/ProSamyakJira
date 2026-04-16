// backend/src/routes/projects.js
const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireProjectPermission } = require('../middleware/rbac');

// All routes require auth
router.use(authenticate);

async function assertProjectMember(projectId, userId) {
  const [rows] = await db.execute(
    'SELECT 1 FROM project_members WHERE project_id=? AND user_id=? LIMIT 1',
    [projectId, userId]
  );
  return rows.length > 0;
}

// GET /api/projects — list all projects for current user
router.get('/', async (req, res) => {
  try {
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isPlatformAdmin = req.user.role === 'ADMIN';
    let query, params;

    if (isSuperAdmin || isPlatformAdmin) {

      query = `
        SELECT p.*,
          u.name AS owner_name,
          'ADMIN' AS user_project_role,
          COUNT(DISTINCT pm.user_id) AS member_count,
          COUNT(DISTINCT i.id)       AS issue_count,
          COUNT(DISTINCT s.id)       AS sprint_count
        FROM projects p
        LEFT JOIN users u           ON u.id = p.owner_id
        LEFT JOIN project_members pm ON pm.project_id = p.id
        LEFT JOIN issues i           ON i.project_id  = p.id
        LEFT JOIN sprints s          ON s.project_id  = p.id
        GROUP BY p.id, u.name
        ORDER BY p.created_at DESC
      `;
      params = [];
    } else {
      query = `
        SELECT p.*,
          u.name AS owner_name,
          pm2.role AS user_project_role,
          COUNT(DISTINCT pm.user_id) AS member_count,
          COUNT(DISTINCT i.id)       AS issue_count,
          COUNT(DISTINCT s.id)       AS sprint_count
        FROM projects p
        JOIN project_members pm2 ON pm2.project_id = p.id AND pm2.user_id = ?
        LEFT JOIN users u           ON u.id = p.owner_id
        LEFT JOIN project_members pm ON pm.project_id = p.id
        LEFT JOIN issues i           ON i.project_id  = p.id
        LEFT JOIN sprints s          ON s.project_id  = p.id
        GROUP BY p.id, pm2.role, u.name
        ORDER BY p.created_at DESC
      `;
      params = [req.user.id];
    }

    const [projects] = await db.execute(query, params);
    res.json({ projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

// GET /api/projects/:id — single project with members
router.get('/:id', async (req, res) => {
  try {
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isPlatformAdmin = req.user.role === 'ADMIN';
    let query, params;

    if (isSuperAdmin || isPlatformAdmin) {

      query = 'SELECT p.* FROM projects p WHERE p.id = ?';
      params = [req.params.id];
    } else {
      query = `
        SELECT p.*
        FROM projects p
        JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
        WHERE p.id = ?
      `;
      params = [req.user.id, req.params.id];
    }

    const [rows] = await db.execute(query, params);
    if (!rows.length) return res.status(404).json({ error: 'Project not found' });

    const [members] = await db.execute(`
      SELECT u.id,u.name,u.email,u.role,u.color,u.is_active, pm.role AS project_role
      FROM project_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = ?
    `, [req.params.id]);

    res.json({ project: { ...rows[0], members } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// POST /api/projects — create project (Super Admin only)
router.post('/', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { name, key_code, description, color = '#3b82f6', memberIds = [] } = req.body;
  if (!name || !key_code) return res.status(400).json({ error: 'Name and key are required' });

  const key = key_code.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,10);

  try {
    const [existing] = await db.execute('SELECT id FROM projects WHERE key_code=?', [key]);
    if (existing.length) return res.status(409).json({ error: 'Project key already exists' });

    const id = uuidv4();
    await db.execute(
      'INSERT INTO projects (id,name,key_code,description,color,owner_id) VALUES (?,?,?,?,?,?)',
      [id, name.trim(), key, description||'', color, req.user.id]
    );

    // Add creator as the initial project member (admin)
    await db.execute(
      'INSERT IGNORE INTO project_members (project_id,user_id,role) VALUES (?,?,?)',
      [id, req.user.id, 'ADMIN']
    );

    // Add selected members
    if (Array.isArray(memberIds)) {
      for (const mid of memberIds) {
        if (mid === req.user.id) continue; // Already added as admin
        await db.execute(
          'INSERT IGNORE INTO project_members (project_id,user_id,role) VALUES (?,?,?)',
          [id, mid, 'USER']
        );
      }
    }


    // Seed default workflow statuses (exactly one DONE)
    const defaultStatuses = [
      { key_code: 'TODO', name: 'To Do', color: '#8b949e', position: 10, is_done: 0 },
      { key_code: 'IN_PROGRESS', name: 'In Progress', color: '#d29922', position: 20, is_done: 0 },
      { key_code: 'REVIEW', name: 'Review', color: '#bc8cff', position: 30, is_done: 0 },
      { key_code: 'DONE', name: 'Done', color: '#3fb950', position: 40, is_done: 1 },
    ];
    for (const st of defaultStatuses) {
      await db.execute(
        'INSERT INTO issue_statuses (id,project_id,key_code,name,color,position,is_done) VALUES (?,?,?,?,?,?,?)',
        [uuidv4(), id, st.key_code, st.name, st.color, st.position, st.is_done]
      );
    }

    // Create default labels
    const defaultLabels = [
      ['frontend','#3b82f6'],['backend','#10b981'],['bug','#ef4444'],
      ['ux','#8b5cf6'],['docs','#f59e0b'],['api','#06b6d4'],
      ['auth','#ec4899'],['security','#f97316']
    ];
    for (const [lname, lcolor] of defaultLabels) {
      await db.execute(
        'INSERT INTO labels (id,name,color,project_id) VALUES (?,?,?,?)',
        [uuidv4(), lname, lcolor, id]
      );
    }

    // Log activity
    await db.execute(
      'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
      [uuidv4(), 'created project', 'project', id, name, req.user.id]
    );

    const [newRows] = await db.execute('SELECT * FROM projects WHERE id=?', [id]);
    res.status(201).json({ project: newRows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// PUT /api/projects/:id (Super Admin only)
router.put('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { name, description, color, memberIds } = req.body;
  const projectId = req.params.id;

  try {
    await db.execute(
      'UPDATE projects SET name=COALESCE(?,name), description=COALESCE(?,description), color=COALESCE(?,color) WHERE id=?',
      [name||null, description||null, color||null, projectId]
    );

    if (Array.isArray(memberIds)) {
      // Fetch the project owner to ensure they aren't removed/downgraded if possible
      const [projRows] = await db.execute('SELECT owner_id FROM projects WHERE id=?', [projectId]);
      const ownerId = projRows[0]?.owner_id;

      // Simple sync: remove all non-owner members and re-add selected ones
      // Or better: wipe and re-add but ensure owner is always ADMIN
      await db.execute('DELETE FROM project_members WHERE project_id=?', [projectId]);
      
      // Always add the owner back as ADMIN
      if (ownerId) {
        await db.execute(
          'INSERT IGNORE INTO project_members (project_id, user_id, role) VALUES (?,?,?)',
          [projectId, ownerId, 'ADMIN']
        );
      }

      for (const mid of memberIds) {
        if (mid === ownerId) continue;
        await db.execute(
          'INSERT IGNORE INTO project_members (project_id, user_id, role) VALUES (?,?,?)',
          [projectId, mid, 'USER']
        );
      }
    }

    const [rows] = await db.execute('SELECT * FROM projects WHERE id=?', [projectId]);
    res.json({ project: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update project' });
  }
});


// DELETE /api/projects/:id (Super Admin only)
router.delete('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  try {
    await db.execute('DELETE FROM projects WHERE id=?', [req.params.id]);
    res.json({ message: 'Project deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

// GET /api/projects/:id/members
router.get('/:id/members', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT u.id, u.name, u.email, u.color, u.is_active, pm.role
      FROM users u
      JOIN project_members pm ON pm.user_id = u.id
      WHERE pm.project_id = ?
    `, [req.params.id]);
    res.json({ members: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

// POST /api/projects/:id/members — onboarding existing users to project
router.post('/:id/members', requireProjectPermission(['ADMIN']), async (req, res) => {
  const { user_email, role = 'USER' } = req.body;
  if (!user_email) return res.status(400).json({ error: 'User email required' });

  try {
    const [uRows] = await db.execute('SELECT id FROM users WHERE email=?', [user_email.toLowerCase()]);
    if (!uRows.length) return res.status(404).json({ error: 'User not found' });
    const userId = uRows[0].id;

    await db.execute(
      'INSERT INTO project_members (project_id, user_id, role) VALUES (?,?,?) ON DUPLICATE KEY UPDATE role=VALUES(role)',
      [req.params.id, userId, role]
    );

    res.json({ message: 'User added to project', userId, role });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add member' });
  }
});

// GET /api/projects/:id/labels
router.get('/:id/labels', async (req, res) => {
  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const [labels] = await db.execute(
      'SELECT * FROM labels WHERE project_id=? ORDER BY name', [req.params.id]
    );
    res.json({ labels });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch labels' });
  }
});

// GET /api/projects/:id/statuses — workflow for the project
router.get('/:id/statuses', async (req, res) => {
  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const [statuses] = await db.execute(
      'SELECT key_code, name, color, position, is_done FROM issue_statuses WHERE project_id=? ORDER BY position ASC, created_at ASC',
      [req.params.id]
    );
    res.json({ statuses });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch statuses' });
  }
});

// POST /api/projects/:id/statuses — create or upsert status
router.post('/:id/statuses', requireRole('ADMIN','MANAGER'), async (req, res) => {
  const { key_code, name, color = '#8b949e', position = 0, is_done = false } = req.body;
  if (!key_code || !name) return res.status(400).json({ error: 'key_code and name are required' });

  const key = String(key_code).toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
  const doneFlag = (is_done === true || is_done === 1) ? 1 : 0;

  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    // If this status is marked as done, clear is_done on all other statuses
    if (doneFlag === 1) {
      await db.execute(
        'UPDATE issue_statuses SET is_done=0 WHERE project_id=? AND key_code<>?',
        [req.params.id, key]
      );
    } else {
      // Enforce: project must always have exactly one done status.
      const [cntRows] = await db.execute(
        'SELECT COUNT(*) AS c FROM issue_statuses WHERE project_id=? AND is_done=1 AND key_code<>?',
        [req.params.id, key]
      );
      if ((cntRows[0]?.c || 0) === 0) {
        return res.status(400).json({ error: 'Project must have at least one done status' });
      }
    }

    await db.execute(
      `
      INSERT INTO issue_statuses (id, project_id, key_code, name, color, position, is_done)
      VALUES (?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        name=VALUES(name),
        color=VALUES(color),
        position=VALUES(position),
        is_done=VALUES(is_done)
      `,
      [uuidv4(), req.params.id, key, name.trim(), color, parseInt(position) || 0, doneFlag]
    );

    const [statuses] = await db.execute(
      'SELECT key_code, name, color, position, is_done FROM issue_statuses WHERE project_id=? ORDER BY position ASC',
      [req.params.id]
    );
    res.json({ statuses });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save status' });
  }
});

// DELETE /api/projects/:id/statuses/:key_code — remove a status (cannot delete the done status)
router.delete('/:id/statuses/:key_code', requireRole('ADMIN','MANAGER'), async (req, res) => {
  const key = String(req.params.key_code).toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const [stRows] = await db.execute(
      'SELECT is_done FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
      [req.params.id, key]
    );
    if (!stRows.length) return res.status(404).json({ error: 'Status not found' });
    if (stRows[0].is_done === 1) return res.status(400).json({ error: 'Cannot delete the done status' });

    const [usedRows] = await db.execute(
      'SELECT COUNT(*) AS c FROM issues WHERE project_id=? AND status=?',
      [req.params.id, key]
    );
    if ((usedRows[0]?.c || 0) > 0) return res.status(400).json({ error: 'Status is in use by issues' });

    await db.execute(
      'DELETE FROM issue_statuses WHERE project_id=? AND key_code=?',
      [req.params.id, key]
    );

    res.json({ message: 'Status removed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete status' });
  }
});

// PATCH /api/projects/:id/statuses/:key_code/move — swap with adjacent status by position
router.patch('/:id/statuses/:key_code/move', requireRole('ADMIN','MANAGER'), async (req, res) => {
  const key = String(req.params.key_code).toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
  const { direction } = req.body || {};
  const dir = direction === 'up' ? 'up' : (direction === 'down' ? 'down' : null);
  if (!dir) return res.status(400).json({ error: 'direction must be up or down' });

  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const [targetRows] = await db.execute(
      'SELECT position FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
      [req.params.id, key]
    );
    if (!targetRows.length) return res.status(404).json({ error: 'Status not found' });
    const targetPos = targetRows[0].position;

    let neighborSql;
    // IMPORTANT: exclude the moving status itself; otherwise swaps can become a no-op.
    if (dir === 'up') {
      neighborSql = `
        SELECT key_code, position
        FROM issue_statuses
        WHERE project_id=? AND key_code<>? AND position < ?
        ORDER BY position DESC, created_at DESC
        LIMIT 1
      `;
    } else {
      neighborSql = `
        SELECT key_code, position
        FROM issue_statuses
        WHERE project_id=? AND key_code<>? AND position > ?
        ORDER BY position ASC, created_at ASC
        LIMIT 1
      `;
    }

    const [neighborRows] = dir === 'up'
      ? await db.execute(neighborSql, [req.params.id, key, targetPos])
      : await db.execute(neighborSql, [req.params.id, key, targetPos]);

    if (!neighborRows.length) return res.json({ statuses: [], message: 'Already at boundary' });
    const neighborKey = neighborRows[0].key_code;
    const neighborPos = neighborRows[0].position;

    // Swap positions
    await db.execute(
      'UPDATE issue_statuses SET position=? WHERE project_id=? AND key_code=?',
      [neighborPos, req.params.id, key]
    );
    await db.execute(
      'UPDATE issue_statuses SET position=? WHERE project_id=? AND key_code=?',
      [targetPos, req.params.id, neighborKey]
    );

    const [statuses] = await db.execute(
      'SELECT key_code, name, color, position, is_done FROM issue_statuses WHERE project_id=? ORDER BY position ASC, created_at ASC',
      [req.params.id]
    );
    res.json({ statuses });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to move status' });
  }
});

// GET /api/projects/:id/stats
router.get('/:id/stats', async (req, res) => {
  try {
    const isPrivileged = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    const allowed = isPrivileged || await assertProjectMember(req.params.id, req.user.id);
    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const [byStatus] = await db.execute(
      'SELECT status, COUNT(*) as count FROM issues WHERE project_id=? GROUP BY status',
      [req.params.id]
    );
    const [byPriority] = await db.execute(
      'SELECT priority, COUNT(*) as count FROM issues WHERE project_id=? GROUP BY priority',
      [req.params.id]
    );
    res.json({
      byStatus: Object.fromEntries(byStatus.map(r => [r.status, r.count])),
      byPriority: Object.fromEntries(byPriority.map(r => [r.priority, r.count])),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;
