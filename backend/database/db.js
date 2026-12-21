// SQLite adapter preserving the result shape expected by the existing route handlers.
// This lets the API contracts stay stable while the database engine changes.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
require('dotenv').config();

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.SQLITE_PATH
  ? path.resolve(process.env.SQLITE_PATH)
  : path.join(dataDir, 'homecareAI.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

sqlite.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'other' CHECK(type IN ('electricity','water','gas','internet','rent','other')),
  amount NUMERIC NOT NULL,
  due_date TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  is_paid INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bills_user ON bills(user_id);
CREATE INDEX IF NOT EXISTS idx_bills_due_date ON bills(due_date);
CREATE INDEX IF NOT EXISTS idx_bills_type ON bills(type);
CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  due_date TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),
  category TEXT NOT NULL DEFAULT 'general',
  estimated_cost NUMERIC NOT NULL DEFAULT 0,
  actual_cost NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed','overdue')),
  notes TEXT DEFAULT '',
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON maintenance_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON maintenance_tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON maintenance_tasks(status);
CREATE TABLE IF NOT EXISTS bill_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  bill_id INTEGER,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_data BLOB NOT NULL,
  provider TEXT,
  invoice_number TEXT,
  extracted_data_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'needs_review' CHECK(status IN ('saved','needs_review','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(bill_id) REFERENCES bills(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_bill_documents_user ON bill_documents(user_id);
`);

function translateSql(sql) {
  return sql
    .replace(/\bYEAR\s*\(\s*([\w.]+)\s*\)/gi, "CAST(strftime('%Y', $1) AS INTEGER)")
    .replace(/\bMONTH\s*\(\s*([\w.]+)\s*\)/gi, "CAST(strftime('%m', $1) AS INTEGER)")
    .replace(/\bCURDATE\s*\(\s*\)/gi, "date('now','localtime')")
    .replace(/\bNOW\s*\(\s*\)/gi, "datetime('now','localtime')")
    .replace(/DATE_ADD\s*\(\s*date\('now','localtime'\)\s*,\s*INTERVAL\s+(\d+)\s+DAY\s*\)/gi, "date('now','localtime','+$1 days')");
}

async function execute(sql, params = []) {
  const translated = translateSql(sql);
  const statement = sqlite.prepare(translated);
  if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(translated)) {
    return [statement.all(...params)];
  }
  const result = statement.run(...params);
  return [{
    insertId: Number(result.lastInsertRowid || 0),
    affectedRows: Number(result.changes || 0),
    changedRows: Number(result.changes || 0),
  }];
}

function transaction(callback) {
  sqlite.exec('BEGIN');
  try {
    const result = callback(sqlite);
    sqlite.exec('COMMIT');
    return result;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { execute, transaction, sqlite, dbPath };
