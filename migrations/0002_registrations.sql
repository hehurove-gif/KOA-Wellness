-- Un boleto por persona y publicación. El estado "paid" de un cobro solo lo pone el webhook firmado.
CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  post_id TEXT NOT NULL REFERENCES posts(id),
  status TEXT NOT NULL CHECK (status IN ('pending','processing','paid','review','failed','refunded')),
  amount INTEGER NOT NULL,
  attempt INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL DEFAULT 0,
  stripe_session_id TEXT,
  stripe_payment_intent TEXT,
  checkout_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, post_id)
);
