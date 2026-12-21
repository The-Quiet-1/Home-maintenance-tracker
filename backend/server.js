require('dotenv').config();
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const logger = require('./utils/logger');
const app = express();
const PORT = Number(process.env.PORT || 5000);

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// Log API requests with status and response duration; never log request bodies.
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();

  const started = Date.now();
  res.on('finish', () => {
    const meta = {
      method: req.method,
      route: req.path,
      status: res.statusCode,
      durationMs: Date.now() - started,
    };

    if (res.statusCode >= 500) {
      logger.error('HTTP', 'Request failed', meta);
    } else if (res.statusCode >= 400) {
      logger.warn('HTTP', 'Request returned a client error', meta);
    } else {
      logger.info('HTTP', 'Request completed', meta);
    }
  });

  next();
});
app.get('/api/health', (req, res) => res.json({ status: 'ok', ai: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'PASTE_YOUR_GEMINI_API_KEY_HERE'), model: process.env.GEMINI_MODEL || 'gemini-3.8-flash', database: 'sqlite' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/bills', require('./routes/bills'));
app.use('/api/maintenance', require('./routes/maintenance'));
app.use('/api/ai', require('./routes/ai'));
// Express now serves the frontend directly; Nginx is no longer required.
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use((req, res) => res.status(404).json({ message: `Route ${req.method} ${req.path} not found.` }));
app.use((err, req, res, next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'File is too large. Maximum size is 10 MB.' });
  if (err?.message?.startsWith('Upload a PDF')) return res.status(415).json({ message: err.message });
  logger.error('SERVER', 'Unhandled request error', { code: err?.code, message: err?.message });
  return res.status(500).json({ message: 'Internal server error.' });
});
app.listen(PORT, () => logger.success('SERVER', 'HomeCare AI is running', { url: `http://localhost:${PORT}`, port: PORT, database: 'SQLite' }));
module.exports = app;
