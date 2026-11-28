-- +goose Up
-- How a PDF lays out its pages. An empty value follows the default in the
-- settings, so only books the reader switched by hand keep their own layout.
ALTER TABLE book_reading_states
    ADD COLUMN page_layout TEXT NOT NULL DEFAULT ''
        CHECK (page_layout IN ('', 'single', 'spread'));

-- +goose Down
ALTER TABLE book_reading_states DROP COLUMN page_layout;
