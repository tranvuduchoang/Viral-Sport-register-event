-- Idempotent: chạy mỗi lần khởi động
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Tìm kiếm tiếng Việt không dấu: unaccent_vi('Nguyễn Đức') = 'Nguyen Duc'
CREATE OR REPLACE FUNCTION unaccent_vi(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, replace(replace($1, 'đ', 'd'), 'Đ', 'D')) $$;
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL DEFAULT '',
  role          TEXT NOT NULL CHECK (role IN ('admin', 'checkin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS organizations (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  quota      INTEGER CHECK (quota IS NULL OR quota >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS seq_code_public;
CREATE SEQUENCE IF NOT EXISTS seq_code_invited;
CREATE SEQUENCE IF NOT EXISTS seq_code_walkin;

CREATE TABLE IF NOT EXISTS guests (
  id               SERIAL PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  type             TEXT NOT NULL CHECK (type IN ('public', 'invited', 'walkin')),
  status           TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'waitlist')),
  salutation       TEXT NOT NULL CHECK (salutation IN ('Ông', 'Bà')),
  full_name        TEXT NOT NULL,
  organization     TEXT NOT NULL DEFAULT '',
  position         TEXT NOT NULL DEFAULT '',
  phone            TEXT NOT NULL DEFAULT '',
  email            TEXT NOT NULL,
  channels         TEXT[] NOT NULL DEFAULT '{}',
  channel_other    TEXT,
  interests        TEXT[] NOT NULL DEFAULT '{}',
  interest_other   TEXT,
  consent_at       TIMESTAMPTZ,
  inviter_org_id   INTEGER REFERENCES organizations(id) ON DELETE RESTRICT,
  qr_token         TEXT NOT NULL UNIQUE,
  note             TEXT,
  approved_at      TIMESTAMPTZ,
  approved_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  rejected_at      TIMESTAMPTZ,
  checked_in_at    TIMESTAMPTZ,
  checked_in_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  checkin_method   TEXT CHECK (checkin_method IN ('qr', 'manual', 'walkin')),
  reminder_sent_at TIMESTAMPTZ,
  docs_sent_at     TIMESTAMPTZ,
  created_ip       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nâng cấp 22/12: khách mời BTC được phép chưa có email (NULL; chỉ email có giá trị mới phải duy nhất)
ALTER TABLE guests ALTER COLUMN email DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS guests_email_lower_uq ON guests (lower(email));
CREATE INDEX IF NOT EXISTS guests_type_status_idx ON guests (type, status);
CREATE INDEX IF NOT EXISTS guests_checked_in_idx ON guests (checked_in_at);
CREATE INDEX IF NOT EXISTS guests_phone_idx ON guests (phone);

CREATE TABLE IF NOT EXISTS email_queue (
  id          SERIAL PRIMARY KEY,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE CASCADE,
  template    TEXT NOT NULL,
  to_email    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT,
  next_try_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at     TIMESTAMPTZ
);
-- Nâng cấp 03/12 (review Codex #4, #5): trạng thái 'skipped' cho email lỗi thời; lease khi đang gửi
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;
ALTER TABLE email_queue DROP CONSTRAINT IF EXISTS email_queue_status_check;
ALTER TABLE email_queue ADD CONSTRAINT email_queue_status_check
  CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped'));
CREATE INDEX IF NOT EXISTS email_queue_status_idx ON email_queue (status, next_try_at);
CREATE INDEX IF NOT EXISTS email_queue_guest_idx ON email_queue (guest_id);
