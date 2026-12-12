-- name: InsertCollection :one
INSERT INTO collections (name, created_at, updated_at)
VALUES (@name, @created_at, @created_at)
RETURNING id;

-- name: GetCollection :one
SELECT id, name FROM collections WHERE id = @id;

-- name: ListCollections :many
SELECT id, name FROM collections ORDER BY created_at ASC, id ASC;

-- name: ListCollectionBooks :many
SELECT collection_id, book_id
  FROM collection_books
 ORDER BY added_at ASC, book_id ASC;

-- name: RenameCollection :execrows
UPDATE collections
   SET name = @name,
       updated_at = @updated_at
 WHERE id = @id;

-- name: DeleteCollection :execrows
DELETE FROM collections WHERE id = @id;

-- name: InsertCollectionBook :exec
INSERT INTO collection_books (collection_id, book_id, added_at)
VALUES (@collection_id, @book_id, @added_at)
ON CONFLICT DO NOTHING;

-- name: DeleteCollectionBook :exec
DELETE FROM collection_books
 WHERE collection_id = @collection_id AND book_id = @book_id;

-- name: FindCollectionByName :many
SELECT id FROM collections WHERE name = @name;
