// routes/bills.js
// All routes protected — require valid Bearer token.
//
// GET    /api/bills                       list bills (?type= &year= &month=)
// POST   /api/bills                       create a bill
// GET    /api/bills/:id                   get one bill
// PUT    /api/bills/:id                   update a bill
// DELETE /api/bills/:id                   delete a bill
// GET    /api/bills/analysis/monthly      monthly totals (?year=)
// GET    /api/bills/analysis/utilities    per-type stats
// GET    /api/bills/analysis/year/:year   per-type monthly breakdown
//
// ✅ NO CHANGES — this file worked correctly from the start.
//    Important: analysis routes are defined BEFORE /:id to avoid route collision.

const express = require('express');
const db      = require('../database/db');
const authMw  = require('../middleware/auth');
const multer = require('multer');
const { analyzeBillDocument } = require('../services/billAnalyzer');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req, file, cb) => {
  const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  cb(allowed.includes(file.mimetype) ? null : new Error('Upload a PDF, JPG, PNG, or WEBP file.'), allowed.includes(file.mimetype));
} });

const router = express.Router();
router.use(authMw);

// Analyze a household bill, preserve the original file in SQLite, and create a
// bill record only when the key dates and amount were actually extracted.
router.post('/analyze-upload', upload.single('billFile'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a bill file to upload.' });
  try {
    console.log(`[Bill AI] Analyzing ${req.file.originalname} (${req.file.mimetype})`);
    const extracted = await analyzeBillDocument(req.file);
    const allowedTypes = ['electricity', 'water', 'gas', 'internet', 'rent', 'other'];
    const type = allowedTypes.includes(String(extracted.type).toLowerCase()) ? String(extracted.type).toLowerCase() : 'other';
    const amount = Number(extracted.amount);
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const validAmount = Number.isFinite(amount) && amount > 0;
    const validDates = datePattern.test(extracted.dueDate || '') && datePattern.test(extracted.periodStart || '') && datePattern.test(extracted.periodEnd || '') && extracted.periodEnd >= extracted.periodStart;
    const readyToSave = validAmount && validDates;
    const notes = [extracted.provider ? `Provider: ${extracted.provider}` : '', extracted.invoiceNumber ? `Invoice: ${extracted.invoiceNumber}` : '', extracted.currency ? `Currency: ${extracted.currency}` : '', extracted.notes || '', `AI extraction confidence: ${extracted.confidence || 'unknown'}`, `Source file: ${req.file.originalname}`].filter(Boolean).join(' | ');

    let billId = null;
    if (readyToSave) {
      const [result] = await db.execute(
        `INSERT INTO bills (user_id, type, amount, due_date, period_start, period_end, is_paid, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.user.id, type, amount, extracted.dueDate, extracted.periodStart, extracted.periodEnd, extracted.isPaid === true ? 1 : 0, notes]
      );
      billId = result.insertId;
    }

    const [docResult] = await db.execute(
      `INSERT INTO bill_documents (user_id, bill_id, original_filename, mime_type, file_data, provider, invoice_number, extracted_data_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, billId, req.file.originalname, req.file.mimetype, req.file.buffer, extracted.provider || null, extracted.invoiceNumber || null, JSON.stringify(extracted), readyToSave ? 'saved' : 'needs_review']
    );

    let bill = null;
    if (billId) {
      const [rows] = await db.execute('SELECT * FROM bills WHERE id = ? AND user_id = ?', [billId, req.user.id]);
      bill = rows[0] || null;
    }
    console.log(`[Bill AI] ${readyToSave ? 'Saved bill' : 'Saved for review'} document #${docResult.insertId}`);
    return res.status(201).json({
      message: readyToSave ? 'Bill analyzed and added to your bills.' : 'Bill analyzed and stored. Please review the missing fields before adding it to Bills.',
      data: bill,
      extracted,
      document: { id: docResult.insertId, filename: req.file.originalname, status: readyToSave ? 'saved' : 'needs_review', billId },
      needsReview: !readyToSave
    });
  } catch (error) {
    console.error('[Bill AI] Analysis failed:', error.message);
    return res.status(error.code === 'AI_NOT_CONFIGURED' ? 503 : 502).json({ message: error.message || 'Could not analyze this bill.', code: error.code || 'BILL_ANALYSIS_FAILED' });
  }
});

router.get('/documents', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, bill_id, original_filename, mime_type, provider, invoice_number, extracted_data_json, status, created_at
       FROM bill_documents WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20`,
      [req.user.id]
    );
    return res.json({ data: rows.map(row => ({ ...row, extracted: JSON.parse(row.extracted_data_json || '{}') })) });
  } catch (error) {
    console.error('GET /bills/documents error:', error);
    return res.status(500).json({ message: 'Failed to load analyzed bill documents.' });
  }
});

// ── Validation helper ─────────────────────────────────────────────────────────
function validateBill({ type, amount, dueDate, periodStart, periodEnd }) {
  const validTypes = ['electricity', 'water', 'gas', 'internet', 'rent', 'other'];
  if (!type || !validTypes.includes(type))
    return 'type must be one of: electricity, water, gas, other';
  if (!amount || isNaN(amount) || Number(amount) <= 0)
    return 'amount must be a positive number';
  if (!dueDate)     return 'dueDate is required';
  if (!periodStart) return 'periodStart is required';
  if (!periodEnd)   return 'periodEnd is required';
  if (new Date(periodEnd) < new Date(periodStart))
    return 'periodEnd must be on or after periodStart';
  return null;
}

// ── GET /api/bills ────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { type, year, month } = req.query;

  let sql    = 'SELECT * FROM bills WHERE user_id = ?';
  const args = [req.user.id];

  if (type)  { sql += ' AND type = ?';           args.push(type); }
  if (year)  { sql += ' AND YEAR(due_date) = ?';  args.push(Number(year)); }
  if (month) { sql += ' AND MONTH(due_date) = ?'; args.push(Number(month)); }

  sql += ' ORDER BY due_date DESC';

  try {
    const [rows] = await db.execute(sql, args);
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /bills error:', err);
    return res.status(500).json({ message: 'Failed to fetch bills.' });
  }
});

// ── POST /api/bills ───────────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const { type, amount, dueDate, periodStart, periodEnd, isPaid = false, notes = '', documentId } = req.body;

  const error = validateBill({ type, amount, dueDate, periodStart, periodEnd });
  if (error) return res.status(400).json({ message: error });

  try {
    const [result] = await db.execute(
      `INSERT INTO bills
         (user_id, type, amount, due_date, period_start, period_end, is_paid, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, type, amount, dueDate, periodStart, periodEnd, isPaid ? 1 : 0, notes]
    );

    // Link the manually completed bill to its original AI document, if supplied.
    if (documentId) {
      await db.execute(
        `UPDATE bill_documents
         SET bill_id = ?, status = 'saved'
         WHERE id = ? AND user_id = ? AND status = 'needs_review'`,
        [result.insertId, documentId, req.user.id]
      );
    }

    const [rows] = await db.execute(
      'SELECT * FROM bills WHERE id = ? AND user_id = ?',
      [result.insertId, req.user.id]
    );
    return res.status(201).json({ message: 'Bill created.', data: rows[0] });
  } catch (err) {
    console.error('POST /bills error:', err);
    return res.status(500).json({ message: 'Failed to create bill.' });
  }
});

// ── GET /api/bills/analysis/monthly ──────────────────────────────────────────
// Defined BEFORE /:id to prevent Express matching "analysis" as an :id param
router.get('/analysis/monthly', async (req, res) => {
  const year = req.query.year || new Date().getFullYear();

  try {
    const [rows] = await db.execute(
      `SELECT
         MONTH(due_date)   AS month,
         SUM(amount)       AS total_amount,
         COUNT(*)          AS total_bills
       FROM bills
       WHERE user_id = ? AND YEAR(due_date) = ?
       GROUP BY MONTH(due_date)
       ORDER BY month`,
      [req.user.id, Number(year)]
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /bills/analysis/monthly error:', err);
    return res.status(500).json({ message: 'Failed to fetch monthly analysis.' });
  }
});

// ── GET /api/bills/analysis/utilities ────────────────────────────────────────
router.get('/analysis/utilities', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
         type,
         AVG(amount)  AS average_amount,
         MIN(amount)  AS min_amount,
         MAX(amount)  AS max_amount,
         COUNT(*)     AS total_bills
       FROM bills
       WHERE user_id = ?
       GROUP BY type
       ORDER BY type`,
      [req.user.id]
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /bills/analysis/utilities error:', err);
    return res.status(500).json({ message: 'Failed to fetch utility analysis.' });
  }
});

// ── GET /api/bills/analysis/year/:year ───────────────────────────────────────
router.get('/analysis/year/:year', async (req, res) => {
  const year = Number(req.params.year);

  try {
    const [rows] = await db.execute(
      `SELECT
         type,
         MONTH(due_date)  AS month,
         SUM(amount)      AS monthly_total
       FROM bills
       WHERE user_id = ? AND YEAR(due_date) = ?
       GROUP BY type, MONTH(due_date)
       ORDER BY type, month`,
      [req.user.id, year]
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /bills/analysis/year error:', err);
    return res.status(500).json({ message: 'Failed to fetch yearly analysis.' });
  }
});

// ── GET /api/bills/:id ────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM bills WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (rows.length === 0)
      return res.status(404).json({ message: 'Bill not found.' });

    return res.json({ data: rows[0] });
  } catch (err) {
    console.error('GET /bills/:id error:', err);
    return res.status(500).json({ message: 'Failed to fetch bill.' });
  }
});

// ── PUT /api/bills/:id ────────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  const { type, amount, dueDate, periodStart, periodEnd, isPaid, notes } = req.body;

  const error = validateBill({ type, amount, dueDate, periodStart, periodEnd });
  if (error) return res.status(400).json({ message: error });

  try {
    const [result] = await db.execute(
      `UPDATE bills
       SET type = ?, amount = ?, due_date = ?, period_start = ?,
           period_end = ?, is_paid = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [type, amount, dueDate, periodStart, periodEnd, isPaid ? 1 : 0, notes,
       req.params.id, req.user.id]
    );

    if (result.affectedRows === 0)
      return res.status(404).json({ message: 'Bill not found.' });

    const [rows] = await db.execute('SELECT * FROM bills WHERE id = ?', [req.params.id]);
    return res.json({ message: 'Bill updated.', data: rows[0] });
  } catch (err) {
    console.error('PUT /bills/:id error:', err);
    return res.status(500).json({ message: 'Failed to update bill.' });
  }
});

// ── DELETE /api/bills/:id ─────────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await db.execute(
      'DELETE FROM bills WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0)
      return res.status(404).json({ message: 'Bill not found.' });

    return res.json({ message: 'Bill deleted.' });
  } catch (err) {
    console.error('DELETE /bills/:id error:', err);
    return res.status(500).json({ message: 'Failed to delete bill.' });
  }
});

module.exports = router;
