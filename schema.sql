-- Mahalla Usta — baza tuzilishi
-- Buni Supabase (yoki istalgan PostgreSQL) SQL Editor'ida bir marta ishga tushiring

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('mijoz','usta')),
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  addr          TEXT,                 -- mijoz uchun
  kasb          TEXT,                 -- usta uchun: elektrik | santexnik | konditsioner | tozalik
  narx          INTEGER,              -- usta uchun: so'm/soat
  reyting       NUMERIC DEFAULT 5.0,
  masofa        TEXT DEFAULT '—',
  faol          BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id          SERIAL PRIMARY KEY,
  kasb        TEXT NOT NULL,
  mijoz_id    INTEGER NOT NULL REFERENCES users(id),
  usta_id     INTEGER REFERENCES users(id),
  muammo      TEXT,
  manzil      TEXT,
  vaqt        TEXT,
  narx        INTEGER,
  status      TEXT NOT NULL DEFAULT 'kutilmoqda', -- kutilmoqda | qabul qilindi | tugallandi | bekor qilindi
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_kasb ON orders(kasb);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
