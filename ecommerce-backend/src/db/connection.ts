import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type DbClient = DatabaseSync;

const transactionDepth = new WeakMap<DatabaseSync, number>();

export function createDatabase(databasePath: string): DatabaseSync {
  if (databasePath !== ':memory:') {
    const resolvedDir = path.dirname(path.resolve(databasePath));
    fs.mkdirSync(resolvedDir, { recursive: true });
  }

  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (databasePath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  return db;
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = transactionDepth.get(db) ?? 0;
  if (depth === 0) {
    db.exec('BEGIN IMMEDIATE;');
    transactionDepth.set(db, 1);
    try {
      const result = fn();
      db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure if connection already rolled back
      }
      throw err;
    } finally {
      transactionDepth.set(db, 0);
    }
  }

  const savepointName = `sp_${depth}`;
  db.exec(`SAVEPOINT ${savepointName};`);
  transactionDepth.set(db, depth + 1);
  try {
    const result = fn();
    db.exec(`RELEASE SAVEPOINT ${savepointName};`);
    return result;
  } catch (err) {
    try {
      db.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
      db.exec(`RELEASE SAVEPOINT ${savepointName};`);
    } catch {
      // Ignore savepoint rollback errors
    }
    throw err;
  } finally {
    transactionDepth.set(db, depth);
  }
}
