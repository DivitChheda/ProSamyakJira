// backend/src/server.js
// ProSamyak - Express API Server

const express = require('express');
const cors    = require('cors');
const path    = require('path');
require('dotenv').config();

const app = express();

// Trust proxy to get real client IP
app.set('trust proxy', 1);

// Ensure DB schema compatibility (custom statuses, membership checks)
const ensureSchema = require('./config/ensureSchema');

// ── Middleware ─────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5000',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logger (dev only)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`  ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
    });
    next();
  });
}

// ── API Routes ─────────────────────────────────────────────────────
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/projects',    require('./routes/projects'));
app.use('/api/issues',      require('./routes/issues'));
app.use('/api/sprints',     require('./routes/sprints'));
app.use('/api/epics',       require('./routes/epics'));
app.use('/api/users',       require('./routes/users'));
app.use('/api/activity',    require('./routes/activity'));
app.use('/api/custom-fields', require('./routes/customFields'));
app.use('/api/work-logs',    require('./routes/workLogs'));
app.use('/api/reports',     require('./routes/reports'));
app.use('/api/attachments', require('./routes/attachments'));
app.use('/api/submodules',  require('./routes/submodules'));



// ── Health Check ───────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'ProSamyak',
    version: '1.0.0',
    time: new Date().toISOString(),
  });
});

// ── Serve Frontend ─────────────────────────────────────────────────
// Serves the HTML/CSS/JS frontend from the /frontend/public folder
const frontendPath = path.join(__dirname, '../../frontend/public');
app.use(express.static(frontendPath));

// All non-API routes → serve index.html (SPA)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// ── Global Error Handler ───────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

// ── Start ──────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
ensureSchema()
  .then(() => {
    app.listen(PORT, () => {
      console.log('\n' + '═'.repeat(45));
      console.log(`  🚀 ProSamyak running at http://localhost:${PORT}`);
      console.log(`  📡 API base:          http://localhost:${PORT}/api`);
      console.log(`  🏥 Health check:      http://localhost:${PORT}/api/health`);
      console.log('═'.repeat(45) + '\n');
    });
  })
  .catch((err) => {
    console.error('❌ Schema ensure failed:', err.message);
    // Still start the server so you can see other errors in logs.
    app.listen(PORT, () => {});
  });

module.exports = app;
