CREATE TABLE IF NOT EXISTS ludo_supporters (
  google_sub text PRIMARY KEY,
  checkout_id text UNIQUE NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now()
);
