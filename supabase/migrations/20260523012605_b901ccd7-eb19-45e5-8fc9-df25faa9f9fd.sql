-- Add new columns with temporary defaults (table is empty, defaults will be dropped)
ALTER TABLE cards ADD COLUMN name text NOT NULL DEFAULT '';
ALTER TABLE cards ALTER COLUMN name DROP DEFAULT;

ALTER TABLE cards ADD COLUMN set_name text;

ALTER TABLE cards ADD COLUMN rarity text NOT NULL DEFAULT 'common';
ALTER TABLE cards ALTER COLUMN rarity DROP DEFAULT;

ALTER TABLE cards ADD COLUMN purchase_date date;

ALTER TABLE cards ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

-- Change column types
ALTER TABLE cards ALTER COLUMN manabox_id TYPE bigint USING manabox_id::bigint;
ALTER TABLE cards ALTER COLUMN scryfall_id TYPE uuid USING scryfall_id::uuid;

-- Drop removed column
ALTER TABLE cards DROP COLUMN IF EXISTS notes;

-- Add check constraint for positive quantity
ALTER TABLE cards ADD CONSTRAINT cards_quantity_positive CHECK (quantity > 0);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_cards_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_cards_updated_at
BEFORE UPDATE ON cards
FOR EACH ROW
EXECUTE FUNCTION update_cards_updated_at();