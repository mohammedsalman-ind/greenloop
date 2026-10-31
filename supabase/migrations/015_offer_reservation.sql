-- 015_offer_reservation.sql – add reservation reference to offers
-- ---------------------------------------------------------------
ALTER TABLE offers ADD COLUMN reservation_id TEXT;

CREATE INDEX idx_offers_reservation_id ON offers(reservation_id);

