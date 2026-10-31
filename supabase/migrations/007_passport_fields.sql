-- 007_passport_fields.sql – create table for per‑field provenance in a material passport
-- ---------------------------------------------------------------
-- Stores each field (e.g., "materialType", "condition", "grade", custom spec keys)
-- with its value, source (provider/ai/verified/unknown), optional confidence and timestamp.
-- ---------------------------------------------------------------
CREATE TABLE passport_fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  passport_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  value TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ("provider", "ai", "verified", "unknown")),
  confidence REAL,
  updated_at TEXT NOT NULL,
  CONSTRAINT fk_passport FOREIGN KEY (passport_id) REFERENCES material_passport(id) ON DELETE CASCADE,
  CONSTRAINT uq_passport_field UNIQUE (passport_id, field_name)
);

CREATE INDEX idx_passport_fields_passport_id ON passport_fields(passport_id);

