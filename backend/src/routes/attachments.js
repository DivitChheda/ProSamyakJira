const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + uuidv4().slice(0, 8) + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// POST /api/attachments/upload/:issueId
router.post('/upload/:issueId', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { issueId } = req.params;

  try {
    const id = uuidv4();
    await db.execute(
      'INSERT INTO attachments (id, issue_id, filename, stored_name, mimetype, size, uploader_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, issueId, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size, req.user.id]
    );

    const [rows] = await db.execute(`
      SELECT a.*, u.name AS uploader_name FROM attachments a 
      JOIN users u ON u.id = a.uploader_id WHERE a.id = ?
    `, [id]);

    res.status(201).json({ attachment: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save attachment' });
  }
});

// GET /api/attachments/:issueId
router.get('/:issueId', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT a.*, u.name AS uploader_name FROM attachments a 
      JOIN users u ON u.id = a.uploader_id 
      WHERE a.issue_id = ? 
      ORDER BY a.created_at DESC
    `, [req.params.issueId]);
    res.json({ attachments: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch attachments' });
  }
});

// DELETE /api/attachments/:id
router.delete('/:id', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT stored_name FROM attachments WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });

    const filePath = path.join(__dirname, '../../uploads', rows[0].stored_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await db.execute('DELETE FROM attachments WHERE id = ?', [req.params.id]);
    res.json({ message: 'Attachment removed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete attachment' });
  }
});

// GET /api/attachments/download/:id
router.get('/download/:id', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT filename, stored_name FROM attachments WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });

    const filePath = path.join(__dirname, '../../uploads', rows[0].stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing' });

    res.download(filePath, rows[0].filename);
  } catch (err) {
    res.status(500).json({ error: 'Failed to download' });
  }
});

module.exports = router;
