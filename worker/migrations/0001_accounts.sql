-- Lamma accounts: see docs/superpowers/specs/2026-12-15-sign-in-design.md.
-- No names, no contact details, no passwords: only salted, peppered hashes of the phone's password key.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,                       -- random; progress is saved in KV under acct:<id>
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  hash_version INTEGER NOT NULL,             -- 1: HMAC-SHA256(pepper, salt . PBKDF2-SHA256 600k key)
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  recovery_kind TEXT NOT NULL CHECK (recovery_kind IN ('code', 'totp')),
  recovery_salt TEXT,                        -- code: SHA-256(salt . code)
  recovery_hash TEXT,
  totp_sealed TEXT,                          -- totp: the secret, AES-GCM under TOTP_KEY
  totp_last_step INTEGER,                    -- never accept the same step twice
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,               -- SHA-256 of the token; the token stays on the phone
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  last_used INTEGER NOT NULL
);
CREATE INDEX sessions_by_account ON sessions(account_id);

CREATE TABLE attempts (
  key TEXT PRIMARY KEY,                      -- user:<name>:signin, user:<name>:reset, ip:<address>, ip:<address>:signup
  failures INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  wait_until INTEGER NOT NULL
);
