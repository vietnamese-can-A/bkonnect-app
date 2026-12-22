-- Extends 001-003 with what the BKonnect API needs. Those files stay unchanged.

-- Accounts: school email verification, and sessions made of an access and a refresh token.
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;

ALTER TABLE auth_tokens
    ADD COLUMN session_id uuid,
    DROP CONSTRAINT auth_tokens_purpose_check,
    ADD CONSTRAINT auth_tokens_purpose_check
        CHECK (purpose IN ('ACCESS', 'REFRESH', 'PASSWORD_RESET', 'EMAIL_VERIFY'));
CREATE UNIQUE INDEX auth_tokens_session ON auth_tokens (session_id, purpose);
-- Sending a new code replaces the previous one.
DELETE FROM auth_tokens WHERE purpose = 'PASSWORD_RESET';
CREATE UNIQUE INDEX auth_tokens_single_code ON auth_tokens (user_id, purpose)
    WHERE purpose IN ('PASSWORD_RESET', 'EMAIL_VERIFY');

INSERT INTO categories (code, name, icon) VALUES
    ('KEY', 'Chìa khóa & Thẻ', 'key'),
    ('BOOK', 'Sách vở & Dụng cụ', 'book');

-- Found posts: closing, deleting, accent-insensitive search, and buildings outside the list.
ALTER TABLE found_posts
    ALTER COLUMN building_id DROP NOT NULL,
    ADD COLUMN building_name text CHECK (btrim(building_name) <> ''),
    ADD COLUMN search_text text NOT NULL DEFAULT '',
    ADD CONSTRAINT found_posts_one_building CHECK (num_nonnulls(building_id, building_name) = 1),
    DROP CONSTRAINT found_posts_status_check,
    ADD CONSTRAINT found_posts_status_check
        CHECK (status IN ('OPEN', 'RETURNED', 'CLOSED', 'DELETED'));

-- Lost reports: photo, end of the time range, campus and building, closing and deleting.
ALTER TABLE lost_reports
    ADD COLUMN image_url text,
    ADD COLUMN lost_until timestamptz,
    ADD COLUMN campus_code text REFERENCES campuses,
    ADD COLUMN building_name text CHECK (btrim(building_name) <> ''),
    ADD CONSTRAINT lost_reports_time_range CHECK (lost_until >= lost_at),
    DROP CONSTRAINT lost_reports_possible_locations_check,
    ADD CONSTRAINT lost_reports_possible_locations_check CHECK (
        cardinality(possible_locations) > 0
        OR (campus_code IS NOT NULL AND building_name IS NOT NULL)
    ),
    DROP CONSTRAINT lost_reports_status_check,
    ADD CONSTRAINT lost_reports_status_check
        CHECK (status IN ('SEARCHING', 'RECOVERED', 'CLOSED', 'DELETED'));

-- Claims: PENDING -> ACCEPTED (item reserved) -> COMPLETED or FAILED.
ALTER TABLE claims
    ADD COLUMN lost_report_id uuid REFERENCES lost_reports,
    ADD COLUMN handed_over boolean NOT NULL DEFAULT false,
    ADD COLUMN received boolean NOT NULL DEFAULT false,
    DROP CONSTRAINT claims_status_check,
    ADD CONSTRAINT claims_status_check
        CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED', 'FAILED'));
-- In 003, ACCEPTED on a returned post meant that the handover was finished.
UPDATE claims c SET status = 'COMPLETED', handed_over = true, received = true
FROM found_posts p
WHERE p.id = c.found_post_id AND p.status = 'RETURNED' AND c.status = 'ACCEPTED';
ALTER TABLE claims ADD CONSTRAINT claims_both_confirmed
    CHECK (status <> 'COMPLETED' OR (handed_over AND received));
CREATE UNIQUE INDEX claims_accepted_report ON claims (lost_report_id) WHERE status = 'ACCEPTED';
CREATE INDEX claims_report ON claims (lost_report_id);

-- Same signature as in 003. It now finishes an ACCEPTED claim that both sides have confirmed.
-- report_id must be the report linked to that claim, or NULL when there is none.
CREATE OR REPLACE FUNCTION complete_handover(
    post_id uuid,
    recipient_id uuid,
    report_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    accepted_id uuid;
BEGIN
    PERFORM 1 FROM found_posts WHERE id = post_id AND status = 'OPEN' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF report_id IS NOT NULL THEN
        PERFORM 1 FROM lost_reports
        WHERE id = report_id AND owner_id = recipient_id AND status = 'SEARCHING'
        FOR UPDATE;
        IF NOT FOUND THEN
            RETURN false;
        END IF;
    END IF;

    SELECT id INTO accepted_id FROM claims
    WHERE found_post_id = post_id AND claimant_id = recipient_id AND status = 'ACCEPTED'
        AND handed_over AND received AND lost_report_id IS NOT DISTINCT FROM report_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    -- Two independent handovers can share competing matches and claims. Lock them consistently.
    PERFORM 1 FROM matches
    WHERE status = 'POSSIBLE' AND (found_post_id = post_id OR lost_report_id = report_id)
    ORDER BY id FOR UPDATE;
    PERFORM 1 FROM claims
    WHERE status = 'PENDING' AND (found_post_id = post_id OR lost_report_id = report_id)
    ORDER BY id FOR UPDATE;

    UPDATE found_posts SET status = 'RETURNED' WHERE id = post_id;
    UPDATE lost_reports SET status = 'RECOVERED' WHERE id = report_id;
    UPDATE claims SET status = 'COMPLETED' WHERE id = accepted_id;

    -- The API only stores a match once its owner reads or dismisses it, so there may be none.
    UPDATE matches SET status = 'COMPLETED', is_read = true
    WHERE lost_report_id = report_id AND found_post_id = post_id;
    UPDATE matches SET status = 'DISMISSED', is_read = true
    WHERE status = 'POSSIBLE' AND (found_post_id = post_id OR lost_report_id = report_id);
    UPDATE claims SET status = 'REJECTED'
    WHERE status = 'PENDING' AND (found_post_id = post_id OR lost_report_id = report_id);

    RETURN true;
END;
$$;
