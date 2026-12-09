-- +goose Up
-- A note the reader wrote on a highlight. An empty value means no note.
ALTER TABLE book_highlights ADD COLUMN note TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE book_highlights DROP COLUMN note;
