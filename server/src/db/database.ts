import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ruta raíz del proyecto (opo-saas-core/)
const PROJECT_ROOT = path.resolve(__dirname, '../../../');
const DB_DIR = path.join(PROJECT_ROOT, 'data', 'db');
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'opo_core.sqlite');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

export const db = new Database(DB_PATH);

export function initDb(): void {
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  db.exec(schema);
}
