CREATE TABLE accounts (
 id TEXT PRIMARY KEY NOT NULL,
 email TEXT UNIQUE,
 salt TEXT,
 password_hash TEXT,
 token_hash TEXT UNIQUE NOT NULL,
 expires_at INTEGER NOT NULL,
 state TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 0
);
