CREATE SCHEMA IF NOT EXISTS insurance_app;
REVOKE ALL ON SCHEMA insurance_app FROM public, anon, authenticated;
SET LOCAL search_path=insurance_app,pg_catalog;
CREATE TABLE settings(key text primary key,value jsonb not null);
CREATE TABLE owners(user_id uuid primary key references auth.users(id),active boolean not null default true);
CREATE TABLE records(key text primary key,value jsonb not null,metadata jsonb not null);
CREATE TABLE guests(token_hash text primary key,subject text unique not null,expires_at double precision not null);
CREATE TABLE limits(key text primary key,slot double precision not null,count DOUBLE PRECISION not null);
INSERT INTO settings VALUES('runtime',jsonb_build_object('OPERATOR_LOGIN_SECRET',encode(extensions.gen_random_bytes(48),'hex'),'OPERATOR_LOGIN_DEVICES','[]'));
CREATE TABLE operator_accounts (
  subject TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL CHECK(role = 'admin'),
  updated_at DOUBLE PRECISION NOT NULL
);

CREATE TABLE operator_login_challenges (
  challenge_id TEXT PRIMARY KEY NOT NULL,
  owner_subject TEXT NOT NULL,
  device_id TEXT NOT NULL,
  insurer_id TEXT NOT NULL,
  login_session_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose = 'operator_login'),
  expires_at DOUBLE PRECISION NOT NULL,
  created_at DOUBLE PRECISION NOT NULL,
  updated_at DOUBLE PRECISION NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('waiting','queued','claimed','input_complete','expired','interrupted')),
  delivery_id TEXT UNIQUE,
  code_cipher TEXT,
  code_signature TEXT,
  claimed_at DOUBLE PRECISION
);

CREATE INDEX operator_login_owner_time ON operator_login_challenges(owner_subject, created_at);

CREATE UNIQUE INDEX operator_login_active ON operator_login_challenges(owner_subject, device_id, insurer_id)
WHERE state IN ('waiting','queued','claimed');

CREATE TABLE operator_device_downloads (
 generation TEXT PRIMARY KEY NOT NULL,
 device_id TEXT NOT NULL,
 owner_subject TEXT NOT NULL,
 downloaded_at DOUBLE PRECISION NOT NULL
);

CREATE TABLE operator_phones (phone_id TEXT PRIMARY KEY NOT NULL, owner_subject TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, active DOUBLE PRECISION NOT NULL DEFAULT 1, created_at DOUBLE PRECISION NOT NULL);
CREATE INDEX operator_phones_owner ON operator_phones(owner_subject);

CREATE TABLE IF NOT EXISTS coverage_start_events (request_id TEXT PRIMARY KEY, stage TEXT NOT NULL, updated_at DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS coverage_requests (
 id TEXT PRIMARY KEY, subject TEXT NOT NULL, record_id TEXT NOT NULL, device_owner TEXT NOT NULL,
 device_id TEXT NOT NULL, state TEXT NOT NULL, payload_cipher TEXT, result_cipher TEXT,
 claim_id TEXT, challenge_id TEXT, code_cipher TEXT, code_expires DOUBLE PRECISION, code_attempts DOUBLE PRECISION NOT NULL DEFAULT 0,
 created_at DOUBLE PRECISION NOT NULL, updated_at DOUBLE PRECISION NOT NULL, expires_at DOUBLE PRECISION NOT NULL, error TEXT
);
CREATE TABLE IF NOT EXISTS lotte_operator_progress(owner TEXT PRIMARY KEY, session TEXT NOT NULL, stage TEXT NOT NULL, reason TEXT NOT NULL, updated DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS operator_manual_inputs(owner_subject TEXT NOT NULL,insurer_id TEXT NOT NULL,revision TEXT NOT NULL,cipher TEXT NOT NULL,confirmed DOUBLE PRECISION NOT NULL,updated_at DOUBLE PRECISION NOT NULL,PRIMARY KEY(owner_subject,insurer_id));
CREATE TABLE IF NOT EXISTS operator_sms_intents(
 intent_id TEXT PRIMARY KEY,owner_subject TEXT NOT NULL,device_id TEXT NOT NULL,
 insurer_id TEXT NOT NULL,login_session_id TEXT NOT NULL,state TEXT NOT NULL,
 client_id TEXT,ready_at DOUBLE PRECISION,lease_until DOUBLE PRECISION,dispatch_at DOUBLE PRECISION,
 challenge_id TEXT,created_at DOUBLE PRECISION NOT NULL,listen_until DOUBLE PRECISION NOT NULL,
 otp_expires DOUBLE PRECISION,expiry_source TEXT);
CREATE TABLE IF NOT EXISTS operator_code_formats(intent_id TEXT PRIMARY KEY,code_length DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS admin_customer_batches(owner_subject TEXT NOT NULL,batch_id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(owner_subject,batch_id));
CREATE TABLE IF NOT EXISTS admin_customer_jobs(job_id TEXT PRIMARY KEY,batch_id TEXT NOT NULL,owner_subject TEXT NOT NULL,device_id TEXT NOT NULL,insurer_id TEXT NOT NULL,state TEXT NOT NULL,payload TEXT,signature TEXT NOT NULL,claim_id TEXT,created_at DOUBLE PRECISION NOT NULL,updated_at DOUBLE PRECISION NOT NULL,expires_at DOUBLE PRECISION NOT NULL,UNIQUE(owner_subject,batch_id,insurer_id),UNIQUE(owner_subject,device_id,claim_id));

REVOKE ALL ON ALL TABLES IN SCHEMA insurance_app FROM public,anon,authenticated;
DO $$DECLARE t record; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='insurance_app' LOOP EXECUTE format('ALTER TABLE insurance_app.%I ENABLE ROW LEVEL SECURITY',t.tablename); END LOOP; END$$;
