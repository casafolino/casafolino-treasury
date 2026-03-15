import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'treasury.db');
const schemaPath = path.join(__dirname, 'schema.sql');

// Inizializza il database SQLite
const db = new Database(dbPath, { verbose: console.log });
db.pragma('journal_mode = WAL');

// Applica lo schema al database
try {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);
  console.log('✅ Schema del database applicato con successo.');
} catch (error) {
  console.error("❌ Errore durante l'applicazione dello schema del database:", error);
}

// Chiude il database alla chiusura dell'applicazione
process.on('exit', () => db.close());
process.on('SIGHUP', () => process.exit(128 + 1));
process.on('SIGINT', () => process.exit(128 + 2));
process.on('SIGTERM', () => process.exit(128 + 15));

export default db;
