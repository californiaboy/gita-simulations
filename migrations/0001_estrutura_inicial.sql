-- Gita Simulations — estrutura do banco.
-- Esta migração é aplicada sozinha durante a publicação. Não a edite depois
-- de publicada: para mudar o banco, crie um arquivo novo (0003_..., 0004_...).

CREATE TABLE IF NOT EXISTS products (
  id            TEXT PRIMARY KEY,
  slug          TEXT UNIQUE NOT NULL,
  code          TEXT,                           -- ex.: GS-CFD-01
  kind          TEXT NOT NULL DEFAULT 'paid',   -- 'paid' | 'free'
  category      TEXT DEFAULT 'outro',           -- cfd | fem | thermal | optics | electromagnetics | molecular | math | outro
  status        TEXT NOT NULL DEFAULT 'draft',  -- 'draft' | 'published'
  version       TEXT DEFAULT '1.0.0',
  platform      TEXT DEFAULT 'Linux x86_64',
  license       TEXT DEFAULT 'Licença de uso individual',
  price_brl_cents INTEGER DEFAULT 0,
  price_usd_cents INTEGER,
  r2_key        TEXT,
  filename      TEXT,
  size_bytes    INTEGER DEFAULT 0,
  sha256        TEXT,
  entry_files   TEXT,                           -- JSON: arquivos principais detectados
  analysis_json TEXT,                           -- JSON bruto da leitura do pacote
  downloads_count INTEGER DEFAULT 0,
  sort_order    INTEGER DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS product_i18n (
  product_id  TEXT NOT NULL,
  lang        TEXT NOT NULL,                    -- 'pt' | 'en' | 'zh'
  name        TEXT,
  tagline     TEXT,
  summary     TEXT,
  description TEXT,
  features    TEXT,                             -- JSON array de strings
  PRIMARY KEY (product_id, lang),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  product_id    TEXT NOT NULL,
  email         TEXT NOT NULL,
  lang          TEXT DEFAULT 'pt',
  amount_cents  INTEGER NOT NULL,
  currency      TEXT NOT NULL,
  provider      TEXT NOT NULL,                  -- 'stripe' | 'mercadopago'
  provider_ref  TEXT,
  payment_ref   TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',-- pending | paid | failed | refunded
  created_at    INTEGER NOT NULL,
  paid_at       INTEGER
);

CREATE TABLE IF NOT EXISTS downloads (
  token       TEXT PRIMARY KEY,
  order_id    TEXT,
  product_id  TEXT NOT NULL,
  email       TEXT,
  max_uses    INTEGER DEFAULT 5,
  uses        INTEGER DEFAULT 0,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS admins (
  id         TEXT PRIMARY KEY,
  email      TEXT UNIQUE NOT NULL,
  pass_hash  TEXT NOT NULL,
  salt       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip    TEXT PRIMARY KEY,
  fails INTEGER DEFAULT 0,
  until INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor      TEXT,
  action     TEXT,
  meta       TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_list ON products(status, kind, category);
CREATE INDEX IF NOT EXISTS idx_orders_ref ON orders(provider_ref);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
