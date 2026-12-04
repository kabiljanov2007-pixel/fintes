-- ==========================================================================
-- PowerFit — схема PostgreSQL (подготовка к подключению backend API).
-- Сущности совпадают с коллекциями localStorage (js/core/store.js):
-- users, trainers, plans, sessions, bookings, purchases, news,
-- achievements, requests, notifications, settings.
-- ==========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

CREATE TYPE user_role AS ENUM ('USER', 'ADMIN');
CREATE TYPE session_type AS ENUM ('gym', 'group', 'personal');
CREATE TYPE weekday AS ENUM ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun');
CREATE TYPE booking_status AS ENUM ('booked', 'done', 'cancelled');
CREATE TYPE purchase_status AS ENUM ('active', 'cancelled', 'refunded');
CREATE TYPE request_status AS ENUM ('new', 'in_progress', 'closed');
CREATE TYPE news_category AS ENUM ('programs', 'promo', 'marathon');
CREATE TYPE achievement_kind AS ENUM ('case', 'cert');

-- Клиенты и администраторы. Роль ADMIN не назначается через регистрацию (проверка на API).
CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  email          CITEXT NOT NULL UNIQUE,
  phone          TEXT CHECK (phone IS NULL OR phone ~ '^\+996 \d{3} \d{3} \d{3}$'),
  password_hash TEXT NOT NULL,              -- argon2id / bcrypt, никогда не plain text
  role           user_role NOT NULL DEFAULT 'USER',
  blocked        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Сессии (refresh-токены) — для httpOnly-cookie или хранения хешей токенов
CREATE TABLE sessions_auth (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Замеры прогресса клиента (вес)
CREATE TABLE progress_entries (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  measured_on DATE NOT NULL,
  weight_kg NUMERIC(5,1) NOT NULL CHECK (weight_kg BETWEEN 30 AND 300)
);
CREATE INDEX progress_user_idx ON progress_entries (user_id, measured_on);

CREATE TABLE trainers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  specialty   TEXT NOT NULL,
  experience_years SMALLINT NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 60),
  bio         TEXT,
  certs       TEXT[] NOT NULL DEFAULT '{}',
  photo_url   TEXT,                          -- файл в объектном хранилище (S3/R2), не base64
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

-- Абонементы. Цена хранится в KGS (сом); изменение цены не меняет уже купленные абонементы.
CREATE TABLE plans (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 730),
  visits        INTEGER CHECK (visits IS NULL OR visits > 0),   -- NULL = безлимит
  price_kgs     NUMERIC(12,2) NOT NULL CHECK (price_kgs >= 0),
  features      TEXT[] NOT NULL DEFAULT '{}',
  popular       BOOLEAN NOT NULL DEFAULT FALSE,
  active        BOOLEAN NOT NULL DEFAULT TRUE
);

-- Регулярные занятия по дням недели
CREATE TABLE sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT NOT NULL,
  type         session_type NOT NULL,
  trainer_id   UUID REFERENCES trainers(id) ON DELETE SET NULL,
  day_of_week  weekday NOT NULL,
  starts_at    TIME NOT NULL,
  duration_min SMALLINT NOT NULL CHECK (duration_min BETWEEN 10 AND 240),
  capacity     SMALLINT NOT NULL CHECK (capacity BETWEEN 1 AND 200),
  active       BOOLEAN NOT NULL DEFAULT TRUE
);

-- Покупки абонементов (история продаж)
CREATE TABLE purchases (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id     UUID REFERENCES plans(id) ON DELETE SET NULL,
  plan_name   TEXT NOT NULL,                 -- снимок названия на момент покупки
  price_kgs   NUMERIC(12,2) NOT NULL,        -- снимок цены на момент покупки
  visits_left INTEGER,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  status      purchase_status NOT NULL DEFAULT 'active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX purchases_user_active_idx ON purchases (user_id, end_date) WHERE status = 'active';
CREATE INDEX purchases_created_idx ON purchases (created_at);

-- Записи на занятия на конкретную дату
CREATE TABLE bookings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id  UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  status      booking_status NOT NULL DEFAULT 'booked',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- одна активная запись клиента на занятие в конкретную дату
  CONSTRAINT bookings_unique_active UNIQUE (user_id, session_id, session_date)
);
CREATE INDEX bookings_session_date_idx ON bookings (session_id, session_date) WHERE status <> 'cancelled';

CREATE TABLE news (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  category    news_category NOT NULL,
  published_on DATE NOT NULL,
  excerpt     TEXT NOT NULL,
  body        TEXT,
  image_url   TEXT,
  published   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE achievements (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         achievement_kind NOT NULL,
  title        TEXT NOT NULL,
  description  TEXT,
  client_label TEXT,                         -- инициалы клиента, например «Алмаз К.»
  result       TEXT,
  trainer_id   UUID REFERENCES trainers(id) ON DELETE SET NULL,
  year         SMALLINT,
  before_url   TEXT,
  after_url    TEXT,
  image_url    TEXT
);

-- Заявки с сайта (контакты, консультации)
CREATE TABLE requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  message     TEXT,
  source      TEXT NOT NULL DEFAULT 'site',
  status      request_status NOT NULL DEFAULT 'new',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX requests_status_idx ON requests (status, created_at DESC);

CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  read        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

-- Настройки клуба (одна строка)
CREATE TABLE club_settings (
  id        SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand     TEXT NOT NULL,
  phone     TEXT NOT NULL,
  whatsapp  TEXT NOT NULL,
  email     TEXT NOT NULL,
  address   TEXT NOT NULL,
  hours     TEXT NOT NULL,
  lat       DOUBLE PRECISION NOT NULL,
  lng       DOUBLE PRECISION NOT NULL
);
INSERT INTO club_settings (id, brand, phone, whatsapp, email, address, hours, lat, lng)
VALUES (1, 'PowerFit', '+996 555 123 456', '996555123456', 'hello@powerfit.kg',
        'г. Бишкек, пр. Чуй, 123', 'Пн–Пт 06:00–23:00 · Сб–Вс 08:00–22:00', 42.8746, 74.5698)
ON CONFLICT (id) DO NOTHING;
