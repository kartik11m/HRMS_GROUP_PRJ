import pool from './db.js'

export async function migrateWorkspace(){
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS dashboard JSONB NOT NULL DEFAULT '{}';
    CREATE INDEX IF NOT EXISTS users_manager ON users(manager_id);
    CREATE INDEX IF NOT EXISTS assigned_work ON tasks(assigned_to,status,due_date);
    CREATE INDEX IF NOT EXISTS revoked_sessions ON blacklisted_tokens(token);
    CREATE TABLE IF NOT EXISTS audit_events (
      id BIGSERIAL PRIMARY KEY, actor INTEGER, action TEXT NOT NULL,
      subject INTEGER, details JSONB NOT NULL DEFAULT '{}', occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS private_files (
      owner INTEGER REFERENCES users(id) ON DELETE CASCADE, filename TEXT NOT NULL,
      content BYTEA NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW(), deleted_at TIMESTAMPTZ,
      PRIMARY KEY(owner,filename)
    );
    CREATE TABLE IF NOT EXISTS account_links(
      owner INTEGER REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (owner,purpose)
    );
    CREATE TABLE IF NOT EXISTS personal_planners (
      owner INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, items JSONB NOT NULL
    );
  `)
}

