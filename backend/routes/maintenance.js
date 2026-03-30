// routes/maintenance.js
// All routes protected — require valid Bearer token.
//
// GET    /api/maintenance                      list tasks (?status=)
// POST   /api/maintenance                      create task
// GET    /api/maintenance/reminders/upcoming   tasks due within 7 days
// GET    /api/maintenance/:id                  get one task
// PUT    /api/maintenance/:id                  update task
// DELETE /api/maintenance/:id                  delete task
// PATCH  /api/maintenance/:id/complete         mark complete + record actual cost
//
// ✅ NO CHANGES — this file worked correctly from the start.
//    Important: /reminders/upcoming is defined BEFORE /:id to avoid collision.

const express = require('express');
const db      = require('../database/db');
const authMw  = require('../middleware/auth');

const router = express.Router();
router.use(authMw);

// ── Overdue sync: auto-mark past-due pending tasks as overdue ─────────────────
async function syncOverdueTasks(userId) {
  await db.execute(
    `UPDATE maintenance_tasks
     SET status = 'overdue'
     WHERE user_id = ? AND status IN ('pending','in_progress')
       AND due_date < CURDATE()`,
    [userId]
  );
}

// ── Validation ────────────────────────────────────────────────────────────────
function validateTask({ title, description, dueDate, priority, status }) {
  if (!title || title.trim() === '')            return 'title is required';
  if (!description || description.trim() === '') return 'description is required';
  if (!dueDate)                                 return 'dueDate is required';
  const validPriority = ['low', 'medium', 'high'];
  if (priority && !validPriority.includes(priority))
    return 'priority must be low, medium, or high';
  const validStatus = ['pending', 'in_progress', 'completed', 'overdue'];
  if (status && !validStatus.includes(status))
    return 'status must be pending, in_progress, completed, or overdue';
  return null;
}

// ── GET /api/maintenance ──────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  await syncOverdueTasks(req.user.id);

  const { status } = req.query;

  let sql    = 'SELECT * FROM maintenance_tasks WHERE user_id = ?';
  const args = [req.user.id];

  if (status) { sql += ' AND status = ?'; args.push(status); }
  sql += ' ORDER BY due_date ASC';

  try {
    const [rows] = await db.execute(sql, args);
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /maintenance error:', err);
    return res.status(500).json({ message: 'Failed to fetch tasks.' });
  }
});

// ── POST /api/maintenance ─────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const {
    title, description, dueDate,
    priority = 'medium', category = 'general',
    estimatedCost = 0, status = 'pending', notes = ''
  } = req.body;

  const error = validateTask({ title, description, dueDate, priority, status });
  if (error) return res.status(400).json({ message: error });

  try {
    const [result] = await db.execute(
      `INSERT INTO maintenance_tasks
         (user_id, title, description, due_date, priority, category, estimated_cost, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, title, description, dueDate, priority, category, estimatedCost, status, notes]
    );

    const [rows] = await db.execute(
      'SELECT * FROM maintenance_tasks WHERE id = ?', [result.insertId]
    );
    return res.status(201).json({ message: 'Task created.', data: rows[0] });
  } catch (err) {
    console.error('POST /maintenance error:', err);
    return res.status(500).json({ message: 'Failed to create task.' });
  }
});

// ── GET /api/maintenance/reminders/upcoming ───────────────────────────────────
// Defined BEFORE /:id to avoid Express matching "reminders" as an :id param
router.get('/reminders/upcoming', async (req, res) => {
  await syncOverdueTasks(req.user.id);

  try {
    const [rows] = await db.execute(
      `SELECT * FROM maintenance_tasks
       WHERE user_id = ?
         AND status IN ('pending','in_progress','overdue')
         AND due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
       ORDER BY due_date ASC
       LIMIT 10`,
      [req.user.id]
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('GET /maintenance/reminders/upcoming error:', err);
    return res.status(500).json({ message: 'Failed to fetch reminders.' });
  }
});

// ── GET /api/maintenance/:id ──────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM maintenance_tasks WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (rows.length === 0)
      return res.status(404).json({ message: 'Task not found.' });

    return res.json({ data: rows[0] });
  } catch (err) {
    console.error('GET /maintenance/:id error:', err);
    return res.status(500).json({ message: 'Failed to fetch task.' });
  }
});

// ── PUT /api/maintenance/:id ──────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  const {
    title, description, dueDate,
    priority, category, estimatedCost, status, notes
  } = req.body;

  const error = validateTask({ title, description, dueDate, priority, status });
  if (error) return res.status(400).json({ message: error });

  try {
    const [result] = await db.execute(
      `UPDATE maintenance_tasks
       SET title = ?, description = ?, due_date = ?, priority = ?,
           category = ?, estimated_cost = ?, status = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [title, description, dueDate, priority, category, estimatedCost, status, notes,
       req.params.id, req.user.id]
    );

    if (result.affectedRows === 0)
      return res.status(404).json({ message: 'Task not found.' });

    const [rows] = await db.execute(
      'SELECT * FROM maintenance_tasks WHERE id = ?', [req.params.id]
    );
    return res.json({ message: 'Task updated.', data: rows[0] });
  } catch (err) {
    console.error('PUT /maintenance/:id error:', err);
    return res.status(500).json({ message: 'Failed to update task.' });
  }
});

// ── DELETE /api/maintenance/:id ───────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await db.execute(
      'DELETE FROM maintenance_tasks WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0)
      return res.status(404).json({ message: 'Task not found.' });

    return res.json({ message: 'Task deleted.' });
  } catch (err) {
    console.error('DELETE /maintenance/:id error:', err);
    return res.status(500).json({ message: 'Failed to delete task.' });
  }
});

// ── PATCH /api/maintenance/:id/complete ───────────────────────────────────────
router.patch('/:id/complete', async (req, res) => {
  const { actualCost = 0 } = req.body;

  try {
    const [result] = await db.execute(
      `UPDATE maintenance_tasks
       SET status = 'completed', actual_cost = ?, completed_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [actualCost, req.params.id, req.user.id]
    );

    if (result.affectedRows === 0)
      return res.status(404).json({ message: 'Task not found.' });

    const [rows] = await db.execute(
      'SELECT * FROM maintenance_tasks WHERE id = ?', [req.params.id]
    );
    return res.json({ message: 'Task marked as completed.', data: rows[0] });
  } catch (err) {
    console.error('PATCH /maintenance/:id/complete error:', err);
    return res.status(500).json({ message: 'Failed to complete task.' });
  }
});

module.exports = router;
