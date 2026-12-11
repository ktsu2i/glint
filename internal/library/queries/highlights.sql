-- name: InsertHighlight :one
INSERT INTO book_highlights (book_id, page_number, color, text, rects, cfi, created_at)
VALUES (@book_id, @page_number, @color, @text, @rects, @cfi, @created_at)
RETURNING id;

-- name: ListHighlights :many
SELECT id, page_number, color, text, rects, cfi, note, created_at
  FROM book_highlights
 WHERE book_id = @book_id
 ORDER BY page_number ASC, id ASC;

-- name: DeleteHighlight :exec
DELETE FROM book_highlights
 WHERE book_id = @book_id AND id = @id;

-- name: UpdateHighlightColor :execrows
UPDATE book_highlights
   SET color = @color
 WHERE book_id = @book_id AND id = @id;

-- name: GetHighlight :one
SELECT id, page_number, color, text, rects, cfi, note, created_at
  FROM book_highlights
 WHERE book_id = @book_id AND id = @id;

-- name: UpdateHighlightNote :execrows
UPDATE book_highlights
   SET note = @note
 WHERE book_id = @book_id AND id = @id;

-- name: ListHighlightNotes :many
SELECT book_id, id, page_number, color, text, rects, cfi, note, created_at
  FROM book_highlights
 WHERE note <> ''
   AND (CAST(@book_id AS TEXT) = '' OR book_id = @book_id)
 ORDER BY id DESC
 LIMIT @row_limit;
