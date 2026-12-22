-- Lock parents in post -> report order, including when a new candidate
-- arrives while another transaction is handing the item over.
CREATE FUNCTION check_open_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM found_posts
    WHERE id = NEW.found_post_id AND status = 'OPEN' FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Found post is unavailable' USING ERRCODE = '23514';
    END IF;

    IF TG_TABLE_NAME = 'matches' THEN
        PERFORM 1 FROM lost_reports
        WHERE id = NEW.lost_report_id AND status = 'SEARCHING' FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Lost report is unavailable' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER check_possible_match
BEFORE INSERT OR UPDATE OF status, found_post_id, lost_report_id ON matches
FOR EACH ROW WHEN (NEW.status = 'POSSIBLE') EXECUTE FUNCTION check_open_item();

CREATE TRIGGER check_pending_claim
BEFORE INSERT OR UPDATE OF status, found_post_id ON claims
FOR EACH ROW WHEN (NEW.status = 'PENDING') EXECUTE FUNCTION check_open_item();

-- The backend verifies the caller's right to confirm the handover.
-- A direct claim may exist without any lost report.
CREATE FUNCTION complete_handover(
    post_id uuid,
    recipient_id uuid,
    report_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM found_posts WHERE id = post_id AND status = 'OPEN' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF report_id IS NULL THEN
        PERFORM 1 FROM claims
        WHERE found_post_id = post_id AND claimant_id = recipient_id AND status = 'PENDING'
        FOR UPDATE;
        IF NOT FOUND THEN
            RETURN false;
        END IF;
    ELSE
        PERFORM 1 FROM lost_reports
        WHERE id = report_id AND owner_id = recipient_id AND status = 'SEARCHING'
        FOR UPDATE;
        IF NOT FOUND THEN
            RETURN false;
        END IF;

        UPDATE matches SET status = 'COMPLETED', is_read = true
        WHERE lost_report_id = report_id AND found_post_id = post_id AND status = 'POSSIBLE';
        IF NOT FOUND THEN
            RETURN false;
        END IF;

        UPDATE lost_reports SET status = 'RECOVERED' WHERE id = report_id;
    END IF;

    UPDATE found_posts SET status = 'RETURNED' WHERE id = post_id;

    -- Two independent handovers can share competing matches. Lock them consistently.
    PERFORM 1 FROM matches
    WHERE status = 'POSSIBLE' AND (found_post_id = post_id OR lost_report_id = report_id)
    ORDER BY id FOR UPDATE;

    UPDATE matches SET status = 'DISMISSED', is_read = true
    WHERE status = 'POSSIBLE' AND (found_post_id = post_id OR lost_report_id = report_id);

    UPDATE claims
    SET status = CASE WHEN claimant_id = recipient_id THEN 'ACCEPTED' ELSE 'REJECTED' END
    WHERE found_post_id = post_id AND status = 'PENDING';

    RETURN true;
END;
$$;
