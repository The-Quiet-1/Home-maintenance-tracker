// database/init.js
// Run once with: node database/init.js
//
// ✅ CHANGE: Replaced ALL connection.execute() with connection.query() for
//    CREATE DATABASE, USE, and CREATE TABLE statements.
//    Reason: mysql2's execute() uses prepared statements which do NOT support
//    DDL commands (CREATE, USE, DROP). Only query() works for DDL.
//    execute() is still correct for data queries (SELECT, INSERT etc.)

require('dotenv').config();
const mysql = require('mysql2/promise');

async function initDatabase() {
  const dbName = process.env.DB_NAME || 'home_tracker';

  // Connect WITHOUT specifying a database first
  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST     || 'localhost',
    port:     process.env.DB_PORT     || 3306,
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  console.log(`Creating database "${dbName}" if it does not exist…`);

  // ✅ CHANGE: was connection.execute() — broke with "not supported in prepared statement protocol"
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await connection.query(`USE \`${dbName}\``);

  console.log('Creating tables…');

  // ✅ CHANGE: was connection.execute() for all three CREATE TABLE statements
  await connection.query(`
    CREATE TABLE IF NOT EXISTS users (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(100)  NOT NULL,
      email      VARCHAR(150)  NOT NULL UNIQUE,
      password   VARCHAR(255)  NOT NULL,
      created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS bills (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      user_id      INT            NOT NULL,
      type         ENUM('electricity','water','gas','other') NOT NULL,
      amount       DECIMAL(10,2)  NOT NULL,
      due_date     DATE           NOT NULL,
      period_start DATE           NOT NULL,
      period_end   DATE           NOT NULL,
      is_paid      TINYINT(1)     DEFAULT 0,
      notes        TEXT,
      created_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
      updated_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_id  (user_id),
      INDEX idx_type     (type),
      INDEX idx_due_date (due_date)
    )
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS maintenance_tasks (
      id             INT AUTO_INCREMENT PRIMARY KEY,
      user_id        INT            NOT NULL,
      title          VARCHAR(200)   NOT NULL,
      description    TEXT           NOT NULL,
      due_date       DATE           NOT NULL,
      priority       ENUM('low','medium','high') DEFAULT 'medium',
      category       VARCHAR(100)   DEFAULT 'general',
      estimated_cost DECIMAL(10,2)  DEFAULT 0.00,
      actual_cost    DECIMAL(10,2)  DEFAULT NULL,
      status         ENUM('pending','in_progress','completed','overdue') DEFAULT 'pending',
      completed_at   TIMESTAMP      NULL,
      notes          TEXT,
      created_at     TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
      updated_at     TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_id  (user_id),
      INDEX idx_status   (status),
      INDEX idx_due_date (due_date)
    )
  `);

  console.log('All tables created successfully.');

  // Seed a demo user (password: demo1234)
  const bcrypt = require('bcryptjs');
  const hash   = await bcrypt.hash('demo1234', 10);

  // ✅ CHANGE: INSERT uses execute() — this is correct because it has user data (? params)
  await connection.query(
    `INSERT IGNORE INTO users (name, email, password) VALUES (?, ?, ?)`,
    ['Demo User', 'demo@example.com', hash]
  );

  console.log('Demo user ready → email: demo@example.com  password: demo1234');
  await connection.end();
  console.log('Database initialisation complete.');
}

initDatabase().catch(err => {
  console.error('Database init failed:', err.message);
  process.exit(1);
});
