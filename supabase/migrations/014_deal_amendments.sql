-- 014_deal_amendments.sql – amendments to a deal (e.g., quantity or price change)
-- ---------------------------------------------------------------
CREATE TABLE deal_amendments (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  proposed_quantity REAL NOT NULL,
  proposed_price_per_t REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  CONSTRAINT fk_deal FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
);

CREATE INDEX idx_deal_amendments_deal_id ON deal_amendments(deal_id);
CREATE INDEX idx_deal_amendments_status ON deal_amendments(status);

