# Implementation Plan - Project-Scoped RBAC for ProSamyak

This document outlines the strategy for implementing Jira-like RBAC where users have specific roles within the context of a project, and a global Super Admin role.

## 1. Database Schema Enhancements

We will leverage the existing MySQL schema, ensuring the roles align with the requested hierarchy.

### Table: `users` (Global Scope)
| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key |
| `role` | ENUM | 'SUPER_ADMIN', 'STANDARD' |

### Table: `project_members` (Project Scope)
| Column | Type | Description |
| :--- | :--- | :--- |
| `project_id` | UUID | Foreign Key (Projects) |
| `user_id` | UUID | Foreign Key (Users) |
| `role` | ENUM | 'ADMIN', 'USER' |

## 2. Permission Matrix

| Feature | Super Admin | Project Admin | Project User |
| :--- | :---: | :---: | :---: |
| Global Settings | ✅ | ❌ | ❌ |
| Manage All Users | ✅ | ❌ | ❌ |
| Create Projects | ✅ | ❌ | ❌ |
| Edit Project Settings | ✅ | ✅ | ❌ |
| Add Members to Project | ✅ | ✅ | ❌ |
| **Create Issue** | ✅ | ✅ | **❌ (Blocked)** |
| **Delete Issue** | ✅ | ✅ | **❌ (Blocked)** |
| View Project | ✅ | ✅ | ✅ |
| Comment on Issue | ✅ | ✅ | ✅ |
| Log Work | ✅ | ✅ | ✅ |
| Update Status (Assigned) | ✅ | ✅ | ✅ |

## 3. Backend Implementation

### A. Middleware: `checkPermission`
We will create a specific middleware that validates both the global role and the project-specific role.

```javascript
// middleware/rbac.js
const db = require('../config/db');

const requireProjectPermission = (requiredRoles) => {
  return async (req, res, next) => {
    try {
      const { id: userId, role: globalRole } = req.user;
      const projectId = req.params.projectId || req.body.project_id || req.query.project_id;

      if (globalRole === 'SUPER_ADMIN') return next();

      if (!projectId) return res.status(400).json({ error: 'Project ID required for access check' });

      const [pms] = await db.execute(
        'SELECT role FROM project_members WHERE project_id = ? AND user_id = ?',
        [projectId, userId]
      );

      if (!pms.length) {
        return res.status(403).json({ error: 'You are not a member of this project' });
      }

      const userProjectRole = pms[0].role;

      if (!requiredRoles.includes(userProjectRole)) {
        return res.status(403).json({ error: 'Insufficient project permissions' });
      }

      req.projectRole = userProjectRole;
      next();
    } catch (err) {
      res.status(500).json({ error: 'Permission check failed' });
    }
  };
};
```

### B. API Route Enforcement
Update `backend/src/routes/issues.js`:
- `POST /` (Create): Only `SUPER_ADMIN` or project `ADMIN`.
- `DELETE /:id`: Only `SUPER_ADMIN` or project `ADMIN`.

## 4. Frontend Implementation

### A. UI Hiding
We will pass the user's role in the specific project to the components.
```tsx
{userProjectRole === 'ADMIN' && <button onClick={...}>Create Issue</button>}
```

## 5. Next Steps
1. Update `backend/src/routes/auth.js` to handle `SUPER_ADMIN` role logic.
2. Update `backend/src/routes/issues.js` to enforce `ADMIN` role for creation.
3. Update `frontend_app/src/pages/Board.tsx` to hide the "Create Issue" button for `USER` roles.
