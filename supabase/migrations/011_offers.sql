-- 011_offers.sql – offers table
-- ---------------------------------------------------------------
CREATE TABLE offers (
  id TEXT PRIMARY KEY,
  passport_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  quantity REAL NOT NULL,
  price_per_t REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  current_version_id TEXT,
  CONSTRAINT fk_passport FOREIGN KEY (passport_id) REFERENCES material_passport(id) ON DELETE CASCADE
);

CREATE INDEX idx_offers_passport_id ON offers(passport_id);
CREATE INDEX idx_offers_status ON offers(status);

