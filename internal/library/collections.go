package library

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ktsu2i/glint/internal/library/librarydb"
)

const MaxCollectionNameLength = 100

var (
	ErrInvalidCollectionName = errors.New("invalid collection name")
	ErrCollectionNameTaken   = errors.New("collection name is already used")
	ErrCollectionNotFound    = errors.New("collection not found")
)

// Collection is a group of books the reader makes. BookIDs are in the order
// the books were added.
type Collection struct {
	ID      int64
	Name    string
	BookIDs []string
}

func collectionName(name string) (string, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || len([]rune(trimmed)) > MaxCollectionNameLength {
		return "", ErrInvalidCollectionName
	}
	return trimmed, nil
}

// nameTaken reports whether another collection than id already has name.
// Names are compared ignoring case.
func nameTaken(ctx context.Context, queries *librarydb.Queries, name string, id int64) error {
	ids, err := queries.FindCollectionByName(ctx, name)
	if err != nil {
		return fmt.Errorf("find collection by name: %w", err)
	}
	for _, found := range ids {
		if found != id {
			return ErrCollectionNameTaken
		}
	}
	return nil
}

func (store *Store) CreateCollection(ctx context.Context, name string, now time.Time) (Collection, error) {
	name, err := collectionName(name)
	if err != nil {
		return Collection{}, err
	}
	var id int64
	err = store.inTx(ctx, func(queries *librarydb.Queries) error {
		if err := nameTaken(ctx, queries, name, 0); err != nil {
			return err
		}
		id, err = queries.InsertCollection(ctx, librarydb.InsertCollectionParams{
			Name:      name,
			CreatedAt: now.UTC().Format(time.RFC3339Nano),
		})
		if err != nil {
			return fmt.Errorf("create collection: %w", err)
		}
		return nil
	})
	if err != nil {
		return Collection{}, err
	}
	return Collection{ID: id, Name: name, BookIDs: []string{}}, nil
}

func (store *Store) RenameCollection(ctx context.Context, id int64, name string, now time.Time) error {
	name, err := collectionName(name)
	if err != nil {
		return err
	}
	return store.inTx(ctx, func(queries *librarydb.Queries) error {
		if err := nameTaken(ctx, queries, name, id); err != nil {
			return err
		}
		affected, err := queries.RenameCollection(ctx, librarydb.RenameCollectionParams{
			Name:      name,
			UpdatedAt: now.UTC().Format(time.RFC3339Nano),
			ID:        id,
		})
		return requireCollectionChanged(affected, err, "rename collection")
	})
}

func (store *Store) DeleteCollection(ctx context.Context, id int64) error {
	affected, err := store.queries.DeleteCollection(ctx, id)
	return requireCollectionChanged(affected, err, "delete collection")
}

func (store *Store) GetCollection(ctx context.Context, id int64) (Collection, error) {
	row, err := store.queries.GetCollection(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return Collection{}, ErrCollectionNotFound
	}
	if err != nil {
		return Collection{}, fmt.Errorf("get collection: %w", err)
	}
	return Collection{ID: row.ID, Name: row.Name}, nil
}

// ListCollections returns every collection in the order they were made, with
// the books in each.
func (store *Store) ListCollections(ctx context.Context) ([]Collection, error) {
	rows, err := store.queries.ListCollections(ctx)
	if err != nil {
		return nil, fmt.Errorf("list collections: %w", err)
	}
	members, err := store.queries.ListCollectionBooks(ctx)
	if err != nil {
		return nil, fmt.Errorf("list collection books: %w", err)
	}
	books := make(map[int64][]string, len(rows))
	for _, member := range members {
		books[member.CollectionID] = append(books[member.CollectionID], member.BookID)
	}
	collections := make([]Collection, len(rows))
	for i, row := range rows {
		bookIDs := books[row.ID]
		if bookIDs == nil {
			bookIDs = []string{}
		}
		collections[i] = Collection{ID: row.ID, Name: row.Name, BookIDs: bookIDs}
	}
	return collections, nil
}

// AddBookToCollection puts a book in a collection. Adding a book that is
// already there changes nothing.
func (store *Store) AddBookToCollection(ctx context.Context, id int64, bookID string, now time.Time) error {
	return store.inTx(ctx, func(queries *librarydb.Queries) error {
		if err := collectionAndBookExist(ctx, queries, id, bookID); err != nil {
			return err
		}
		if err := queries.InsertCollectionBook(ctx, librarydb.InsertCollectionBookParams{
			CollectionID: id,
			BookID:       bookID,
			AddedAt:      now.UTC().Format(time.RFC3339Nano),
		}); err != nil {
			return fmt.Errorf("add book to collection: %w", err)
		}
		return nil
	})
}

// RemoveBookFromCollection takes a book out of a collection. The book stays
// in the library, and removing a book that is not there changes nothing.
func (store *Store) RemoveBookFromCollection(ctx context.Context, id int64, bookID string) error {
	return store.inTx(ctx, func(queries *librarydb.Queries) error {
		if err := collectionAndBookExist(ctx, queries, id, bookID); err != nil {
			return err
		}
		if err := queries.DeleteCollectionBook(ctx, librarydb.DeleteCollectionBookParams{
			CollectionID: id,
			BookID:       bookID,
		}); err != nil {
			return fmt.Errorf("remove book from collection: %w", err)
		}
		return nil
	})
}

func collectionAndBookExist(ctx context.Context, queries *librarydb.Queries, id int64, bookID string) error {
	if _, err := queries.GetCollection(ctx, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrCollectionNotFound
		}
		return fmt.Errorf("get collection: %w", err)
	}
	if _, err := queries.GetBook(ctx, bookID); err != nil {
		return bookQueryError(err)
	}
	return nil
}

func requireCollectionChanged(affected int64, err error, operation string) error {
	if err != nil {
		return fmt.Errorf("%s: %w", operation, err)
	}
	if affected == 0 {
		return ErrCollectionNotFound
	}
	return nil
}
