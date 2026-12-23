-- The finder chooses which details of a found post stay secret until a claim is accepted.
-- Extends 001-004. Those files stay unchanged. Existing posts keep every detail public.
ALTER TABLE found_posts
    ADD COLUMN secret_fields text[] NOT NULL DEFAULT '{}',
    ADD COLUMN secret_description text NOT NULL DEFAULT '',
    ADD CONSTRAINT found_posts_secret_fields_known CHECK (secret_fields <@ ARRAY[
        'category', 'color', 'campus', 'building', 'room', 'foundAt', 'holdingStatus', 'image'
    ]),
    -- Most buildings exist on one campus only, so a public building would give the campus away.
    ADD CONSTRAINT found_posts_secret_campus CHECK (
        NOT secret_fields @> ARRAY['campus'] OR secret_fields @> ARRAY['building']
    );

-- What the claimant wrote for each secret detail, for example {"room": "601"}.
ALTER TABLE claims
    ADD COLUMN answers jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(answers) = 'object');
