CREATE TABLE IF NOT EXISTS staff_users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-zA-Z0-9_.-]{3,64}$'),
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('scanner', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  staff_user_id BIGINT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS eligibility (
  student_number TEXT PRIMARY KEY CHECK (student_number ~ '^[0-9]{1,20}$'),
  eligible BOOLEAN NOT NULL,
  expiry_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  student_number TEXT NOT NULL,
  old_eligible BOOLEAN,
  new_eligible BOOLEAN NOT NULL,
  old_expiry DATE,
  new_expiry DATE,
  changed_by BIGINT NOT NULL REFERENCES staff_users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_student_changed_idx
  ON audit_log (student_number, changed_at DESC, id DESC);
