CREATE TABLE operator_phones (phone_id TEXT PRIMARY KEY NOT NULL, owner_subject TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE INDEX operator_phones_owner ON operator_phones(owner_subject);
