-- Domain columns carry identity, ownership and lifecycle constraints.
-- payload contains validated descriptive fields only (no credentials or author IDs).
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  fullName TEXT NOT NULL,
  studentId TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  passwordHash TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1)),
  createdAt TEXT NOT NULL
) STRICT;

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  finderId TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('OPEN','RETURNED','CLOSED','DELETED')),
  createdAt TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
) STRICT;
CREATE INDEX feed ON items(status, createdAt DESC);
CREATE INDEX by_finder ON items(finderId, createdAt DESC);

CREATE TABLE lostPosts (
  id TEXT PRIMARY KEY,
  ownerId TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('SEARCHING','RECOVERED','CLOSED','DELETED')),
  createdAt TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
) STRICT;
CREATE INDEX by_owner ON lostPosts(ownerId, createdAt DESC);

CREATE TABLE claims (
  id TEXT PRIMARY KEY,
  foundPostId TEXT NOT NULL REFERENCES items(id),
  lostPostId TEXT REFERENCES lostPosts(id),
  claimantId TEXT NOT NULL REFERENCES users(id),
  finderId TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('PENDING','ACCEPTED','REJECTED','COMPLETED','FAILED')),
  note TEXT NOT NULL,
  contactPhone TEXT,
  handedOver INTEGER NOT NULL DEFAULT 0 CHECK (handedOver IN (0,1)),
  received INTEGER NOT NULL DEFAULT 0 CHECK (received IN (0,1)),
  createdAt TEXT NOT NULL,
  CHECK (claimantId <> finderId),
  CHECK (status <> 'COMPLETED' OR (handedOver AND received))
) STRICT;
CREATE UNIQUE INDEX single_item_handover ON claims(foundPostId) WHERE status='ACCEPTED';
CREATE UNIQUE INDEX single_lost_handover ON claims(lostPostId) WHERE status='ACCEPTED';
CREATE UNIQUE INDEX pending_once ON claims(claimantId,foundPostId) WHERE status='PENDING';
CREATE INDEX by_claimant ON claims(claimantId,createdAt DESC);
CREATE INDEX by_recipient ON claims(finderId,createdAt DESC);

CREATE TABLE matchFlags (
  ownerId TEXT NOT NULL REFERENCES users(id),
  matchId TEXT NOT NULL,
  dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0,1)),
  PRIMARY KEY (ownerId,matchId)
) STRICT;
PRAGMA user_version = 1;
