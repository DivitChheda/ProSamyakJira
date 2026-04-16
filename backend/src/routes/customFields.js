// backend/src/routes/customFields.js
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

// GET /api/custom-fields?project_id=...
router.get('/', authenticate, async (req, res, next) => {
  let conn;
  try {
    const { project_id } = req.query;
    if (!project_id) return res.status(400).json({ error: 'project_id is required' });

    conn = await getConn();
    const [rows] = await conn.execute(
      'SELECT * FROM custom_fields WHERE project_id = ? ORDER BY created_at ASC',
      [project_id]
    );

    // Parse JSON options if they are strings (mysql2 should handle JSON type, but just in case)
    const fields = rows.map(r => ({
      ...r,
      options: typeof r.options === 'string' ? JSON.parse(r.options || '[]') : (r.options || [])
    }));

    res.json({ custom_fields: fields });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// POST /api/custom-fields — ADMIN only
router.post('/', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { project_id, name, type, options } = req.body;
    if (!project_id || !name || !type) {
      return res.status(400).json({ error: 'project_id, name, and type are required' });
    }

    const id = uuidv4();
    conn = await getConn();
    await conn.execute(
      'INSERT INTO custom_fields (id, project_id, name, type, options) VALUES (?, ?, ?, ?, ?)',
      [id, project_id, name, type, JSON.stringify(options || [])]
    );

    res.status(201).json({
      custom_field: { id, project_id, name, type, options: options || [] }
    });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// PUT /api/custom-fields/:id — ADMIN only
router.put('/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { name, options } = req.body;
    const { id } = req.params;

    if (!name) return res.status(400).json({ error: 'name is required' });

    conn = await getConn();
    await conn.execute(
      'UPDATE custom_fields SET name = ?, options = ? WHERE id = ?',
      [name, JSON.stringify(options || []), id]
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// DELETE /api/custom-fields/:id — ADMIN only
router.delete('/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  let conn;
  try {
    const { id } = req.params;
    conn = await getConn();
    await conn.execute('DELETE FROM custom_fields WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

module.exports = router;
