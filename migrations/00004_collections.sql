-- +goose Up
-- A collection is a group of books the reader makes on the shelf. A book can
-- be in any number of collections.
CREATE TABLE collections (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (name <> ''),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE collection_books (
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    added_at TEXT NOT NULL,
    PRIMARY KEY (collection_id, book_id)
);

CREATE INDEX idx_collection_books_book ON collection_books(book_id);

-- +goose Down
DROP TABLE collection_books;
DROP TABLE collections;
