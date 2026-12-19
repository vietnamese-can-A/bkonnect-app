CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id text NOT NULL UNIQUE CHECK (btrim(student_id) <> ''),
    full_name text NOT NULL CHECK (btrim(full_name) <> ''),
    email text NOT NULL CHECK (email = btrim(email) AND email <> ''),
    password_hash text NOT NULL CHECK (password_hash <> ''),
    faculty text,
    avatar_url text,
    role text NOT NULL DEFAULT 'STUDENT',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_ci ON users (lower(email));

CREATE TABLE auth_tokens (
    token_hash text PRIMARY KEY CHECK (token_hash <> ''),
    user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    purpose text NOT NULL CHECK (purpose IN ('REFRESH', 'PASSWORD_RESET')),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
    revoked_at timestamptz
);
CREATE INDEX auth_tokens_user ON auth_tokens (user_id, purpose);

CREATE TABLE categories (
    code text PRIMARY KEY,
    name text NOT NULL,
    icon text NOT NULL
);

CREATE TABLE campuses (
    code text PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE buildings (
    id text PRIMARY KEY,
    campus_code text NOT NULL REFERENCES campuses,
    name text NOT NULL,
    UNIQUE (campus_code, name),
    UNIQUE (campus_code, id)
);

CREATE TABLE lost_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users,
    item_name text NOT NULL CHECK (btrim(item_name) <> ''),
    category_code text NOT NULL REFERENCES categories,
    color text NOT NULL,
    private_description text NOT NULL,
    possible_locations text[] NOT NULL CHECK (cardinality(possible_locations) > 0),
    lost_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'SEARCHING' CHECK (status IN ('SEARCHING', 'RECOVERED')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lost_reports_owner ON lost_reports (owner_id, created_at DESC);
CREATE INDEX lost_reports_search ON lost_reports (category_code, lost_at) WHERE status = 'SEARCHING';

CREATE TABLE found_posts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    finder_id uuid NOT NULL REFERENCES users,
    title text NOT NULL CHECK (btrim(title) <> ''),
    category_code text NOT NULL REFERENCES categories,
    color text NOT NULL DEFAULT '',
    description text NOT NULL DEFAULT '',
    campus_code text NOT NULL REFERENCES campuses,
    building_id text NOT NULL,
    room text NOT NULL,
    found_at timestamptz NOT NULL DEFAULT now(),
    image_url text,
    holding_status text NOT NULL CHECK (holding_status IN (
        'KEEPING_BY_SELF', 'KEEPING_BY_SECURITY', 'KEEPING_BY_YOUTH_UNION'
    )),
    status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RETURNED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (campus_code, building_id) REFERENCES buildings (campus_code, id)
);
CREATE INDEX found_posts_finder ON found_posts (finder_id, created_at DESC);
CREATE INDEX found_posts_feed ON found_posts (created_at DESC, id) WHERE status = 'OPEN';
CREATE INDEX found_posts_filter ON found_posts (campus_code, category_code, created_at DESC)
    WHERE status = 'OPEN';

CREATE TABLE matches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lost_report_id uuid NOT NULL REFERENCES lost_reports,
    found_post_id uuid NOT NULL REFERENCES found_posts,
    score smallint NOT NULL CHECK (score BETWEEN 0 AND 10),
    reasons text[] NOT NULL,
    status text NOT NULL DEFAULT 'POSSIBLE' CHECK (status IN ('POSSIBLE', 'DISMISSED', 'COMPLETED')),
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (lost_report_id, found_post_id)
);
CREATE INDEX matches_post ON matches (found_post_id);
CREATE UNIQUE INDEX matches_completed_report ON matches (lost_report_id) WHERE status = 'COMPLETED';
CREATE UNIQUE INDEX matches_completed_post ON matches (found_post_id) WHERE status = 'COMPLETED';

CREATE TABLE claims (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    found_post_id uuid NOT NULL REFERENCES found_posts,
    claimant_id uuid NOT NULL REFERENCES users,
    note text NOT NULL CHECK (btrim(note) <> ''),
    contact_phone text,
    proof_image_url text,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX claims_pending ON claims (found_post_id, claimant_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX claims_accepted ON claims (found_post_id) WHERE status = 'ACCEPTED';
CREATE INDEX claims_claimant ON claims (claimant_id, created_at DESC);
