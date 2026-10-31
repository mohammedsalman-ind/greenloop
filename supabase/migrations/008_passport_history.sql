-- 008_passport_history.sql – keep versioned history of passport field changes
-- ---------------------------------------------------------------
-- Each row records a snapshot of the passport_fields JSON map after a change
-- and lists which fields changed in this transaction.
-- ---------------------------------------------------------------
CREATE TABLE passport_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  passport_id TEXT NOT NULL,
  changed_fields TEXT NOT NULL, -- JSON array of field names
  snapshot TEXT NOT NULL,        -- JSON representation of passport_fields after the change
  created_at TEXT NOT NULL,
  CONSTRAINT fk_passport_hist FOREIGN KEY (passport_id) REFERENCES material_passport(id) ON DELETE CASCADE
);

CREATE INDEX idx_passport_history_passport_id ON passport_history(passport_id);

