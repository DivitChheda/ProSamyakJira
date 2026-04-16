// backend/src/routes/epics.js
const express = require('express');
const router = express.Router();
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const { authenticate, requireRole } = require('../middleware/auth');
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'prosamyak',
};

async function getConn() {
  return await mysql.createConnection(dbConfig);
}

// GET /api/epics?project_id=...
router.get('/', authenticate, async (req, res, next) => {
  let conn;
  try {
    const { project_id } = req.query;
    if (!project_id) return res.status(400).json({ error: 'project_id is required' });

    conn = await getConn();
    const [rows] = await conn.execute(
      'SELECT * FROM epics WHERE project_id = ? ORDER BY created_at DESC',
      [project_id]
    );

    res.json({ epics: rows });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// POST /api/epics — ADMIN only
router.post('/', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { project_id, name, description, color } = req.body;
    if (!project_id || !name) {
      return res.status(400).json({ error: 'project_id and name are required' });
    }

    const id = uuidv4();
    const finalColor = color || '#3b82f6';
    
    conn = await getConn();
    await conn.execute(
      'INSERT INTO epics (id, project_id, name, description, color) VALUES (?, ?, ?, ?, ?)',
      [id, project_id, name, description || '', finalColor]
    );

    res.status(201).json({
      epic: {
        id,
        project_id,
        name,
        description: description || '',
        color: finalColor
      }
    });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// PUT /api/epics/:id — ADMIN only
router.put('/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { name, description, color } = req.body;
    const { id } = req.params;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    conn = await getConn();
    await conn.execute(
      'UPDATE epics SET name = ?, description = ?, color = ? WHERE id = ?',
      [name, description || '', color || '#3b82f6', id]
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// DELETE /api/epics/:id — ADMIN only
router.delete('/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { id } = req.params;

    conn = await getConn();
    await conn.execute('DELETE FROM epics WHERE id = ?', [id]);

    res.json({ success: true });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

module.exports = router;
