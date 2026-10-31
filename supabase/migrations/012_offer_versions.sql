-- 012_offer_versions.sql – version history for offers
-- ---------------------------------------------------------------
CREATE TABLE offer_versions (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL,
  quantity REAL NOT NULL,
  price_per_t REAL NOT NULL,
  created_at TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  CONSTRAINT fk_offer FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
);

CREATE INDEX idx_offer_versions_offer_id ON offer_versions(offer_id);

