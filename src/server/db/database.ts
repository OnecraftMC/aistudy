import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import { CONFIG } from '../../shared/constants';

const dbPath = CONFIG.SQLITE_PATH;

// Ensure directory exists
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const db = new sqlite3.Database(dbPath);

// Promisify methods
export const run = promisify(db.run.bind(db));
export const get = promisify(db.get.bind(db));
export const all = promisify(db.all.bind(db));

export function initializeDatabase() {
  return run(`
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `).then(() => run(`
    CREATE TABLE IF NOT EXISTS rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_id TEXT UNIQUE NOT NULL,
      room_id TEXT NOT NULL,
      target_word TEXT NOT NULL,
      started_at INTEGER,
      ended_at INTEGER,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)).then(() => run(`
    CREATE TABLE IF NOT EXISTS round_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      score INTEGER NOT NULL,
      elapsed_ms INTEGER NOT NULL,
      confidence REAL NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)).then(() => run(`
    CREATE INDEX IF NOT EXISTS idx_round_results_round_id ON round_results(round_id)
  `)).then(() => run(`
    CREATE INDEX IF NOT EXISTS idx_round_results_player_id ON round_results(player_id)
  `));
}

export function closeDatabase() {
  return new Promise<void>((resolve, reject) => {
    db.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}