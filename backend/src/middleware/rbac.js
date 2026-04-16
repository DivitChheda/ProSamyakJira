// backend/src/middleware/rbac.js
const db = require('../config/db');

/**
 * requireProjectPermission
 * @param {string[]} allowedRoles - List of roles allowed to perform this action ('ADMIN', 'USER')
 * 
 * Logic:
 * 1. If global role is SUPER_ADMIN, allow everything.
 * 2. If not, check project_members for this user and this project.
 * 3. Verify member role is in allowedRoles.
 */
function requireProjectPermission(allowedRoles) {
  return async (req, res, next) => {
    try {
      const { id: userId, role: globalRole } = req.user;
      
      // Try to find projectId from params, body, or query
      const projectId = req.params.projectId || req.body.project_id || req.query.project_id;

      // Global Super Admin bypasses all checks
      if (globalRole === 'SUPER_ADMIN') {
        req.projectRole = 'ADMIN'; // Treat as admin for downstream logic
        return next();
      }

      if (!projectId) {
        return res.status(400).json({ error: 'Project context (projectId) is required' });
      }

      // Check project membership and role
      const [members] = await db.execute(
        'SELECT role FROM project_members WHERE project_id = ? AND user_id = ?',
        [projectId, userId]
      );

      if (members.length === 0) {
        return res.status(403).json({ error: 'You are not a member of this project' });
      }

      const userRole = members[0].role;

      if (!allowedRoles.includes(userRole)) {
        return res.status(403).json({ 
          error: `Insufficient project permissions. Required role: ${allowedRoles.join(' or ')}` 
        });
      }

      // Attach role for use in controllers if needed
      req.projectRole = userRole;
      next();
    } catch (err) {
      console.error('RBAC Middleware Error:', err);
      res.status(500).json({ error: 'Failed to verify permissions' });
    }
  };
}

module.exports = { requireProjectPermission };
