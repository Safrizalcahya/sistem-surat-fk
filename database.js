const Database = require("better-sqlite3");

const db = new Database("database.db");

// USERS TABLE
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL
);
`);

// PENGAJUAN TABLE
db.exec(`
CREATE TABLE IF NOT EXISTS pengajuan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  tipe_surat TEXT,
  data_form TEXT,
  tanggal_pengajuan TEXT,
  status TEXT,
  catatan_admin TEXT,
  lampiran TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
`);

module.exports = db;
