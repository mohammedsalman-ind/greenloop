-- 013_deals.sql – deals table
-- ---------------------------------------------------------------
CREATE TABLE deals (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  quantity REAL NOT NULL,
  price_per_t REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','awaiting_payment','ready_for_dispatch','completed','cancelled')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('awaiting','paid','failed','refunded')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CONSTRAINT fk_offer FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
);

CREATE INDEX idx_deals_offer_id ON deals(offer_id);
CREATE INDEX idx_deals_status ON deals(status);

