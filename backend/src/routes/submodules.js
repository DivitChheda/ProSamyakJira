// backend/src/routes/submodules.js
const express = require('express');
const router = express.Router();
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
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

const INTELLIGENT_MAPPING = {
  "Finance": ["Money", "Stocks", "Budgeting", "Expenses", "Revenue", "Accounting", "Payroll"],
  "Marketing": ["SEO", "Ads", "Social Media", "Campaigns", "Branding", "Content", "Emails"],
  "Development": ["Backend", "Frontend", "API", "Testing", "Deployment", "CI/CD", "Database"],
  "HR": ["Recruitment", "Onboarding", "Training", "Personnel", "Benefits", "Culture"],
  "Design": ["UI", "UX", "Graphics", "Prototyping", "Research", "Systems"],
  "Operations": ["Logistics", "Supply Chain", "Processes", "Inventory", "Project Management"]
};

// GET /api/submodules?epic_id=...&epic_name=...
router.get('/', authenticate, async (req, res, next) => {
  let conn;
  try {
    const { epic_id, epic_name, project_id } = req.query;
    conn = await getConn();

    let existing = [];
    if (epic_id) {
       const [rows] = await conn.execute(
        'SELECT * FROM sub_modules WHERE epic_id = ? ORDER BY name ASC',
        [epic_id]
      );
      existing = rows;
    }

    // Suggestions logic
    let suggestions = [];
    if (epic_name) {
      // Find matches in mapping (case-insensitive)
      const key = Object.keys(INTELLIGENT_MAPPING).find(
        k => k.toLowerCase() === epic_name.toLowerCase()
      );
      if (key) {
        suggestions = INTELLIGENT_MAPPING[key];
      }
    }

    res.json({ sub_modules: existing, suggestions });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

// POST /api/submodules
router.post('/', authenticate, async (req, res, next) => {
  let conn;
  try {
    const { epic_id, project_id, name } = req.body;
    if (!epic_id || !project_id || !name) {
      return res.status(400).json({ error: 'epic_id, project_id, and name are required' });
    }

    conn = await getConn();
    
    // Safety: check duplicates in this epic
    const [exists] = await conn.execute(
      'SELECT id FROM sub_modules WHERE epic_id = ? AND LOWER(name) = LOWER(?)',
      [epic_id, name.trim()]
    );
    if (exists.length > 0) {
      return res.json({ id: exists[0].id, name: name.trim(), existing: true });
    }

    const id = uuidv4();
    await conn.execute(
      'INSERT INTO sub_modules (id, name, epic_id, project_id) VALUES (?, ?, ?, ?)',
      [id, name.trim(), epic_id, project_id]
    );

    res.status(201).json({ id, name: name.trim() });
  } catch (err) {
    next(err);
  } finally {
    if (conn) await conn.end();
  }
});

module.exports = router;
