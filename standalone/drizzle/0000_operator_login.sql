CREATE TABLE operator_accounts (
  subject TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL CHECK(role = 'admin'),
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE operator_login_challenges (
  challenge_id TEXT PRIMARY KEY NOT NULL,
  owner_subject TEXT NOT NULL,
  device_id TEXT NOT NULL,
  insurer_id TEXT NOT NULL,
  login_session_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose = 'operator_login'),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('waiting','queued','claimed','input_complete','expired','interrupted')),
  delivery_id TEXT UNIQUE,
  code_cipher TEXT,
  code_signature TEXT,
  claimed_at INTEGER
);
--> statement-breakpoint
CREATE INDEX operator_login_owner_time ON operator_login_challenges(owner_subject, created_at);
--> statement-breakpoint
CREATE UNIQUE INDEX operator_login_active ON operator_login_challenges(owner_subject, device_id, insurer_id)
WHERE state IN ('waiting','queued','claimed');
