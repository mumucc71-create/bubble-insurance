CREATE TABLE insurance_app.admin_principals(owner_id text PRIMARY KEY, active boolean NOT NULL DEFAULT true);
CREATE TABLE insurance_app.admin_devices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id text NOT NULL REFERENCES insurance_app.admin_principals(owner_id),label text NOT NULL,pairing_hash text UNIQUE NOT NULL,token_hash text UNIQUE,active boolean NOT NULL DEFAULT true,created_at double precision NOT NULL,paired_at double precision);
ALTER TABLE insurance_app.admin_principals ENABLE ROW LEVEL SECURITY;
ALTER TABLE insurance_app.admin_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON insurance_app.admin_principals,insurance_app.admin_devices FROM public,anon,authenticated;
