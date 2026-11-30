package library

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"

	"github.com/ktsu2i/glint/internal/library/librarydb"
	"github.com/ktsu2i/glint/internal/sqlite"
	"github.com/ktsu2i/glint/migrations"
)

var (
	ErrLibraryNotFound       = errors.New("library database not found")
	ErrLibrarySchemaMismatch = errors.New("library database schema does not match this build")
)

// OpenReadOnly opens an existing library without migrating or writing to it, so
// another process can read the library while the app has it open. It fails with
// ErrLibrarySchemaMismatch when the database is not at the schema this build expects.
func OpenReadOnly(ctx context.Context, path string) (*Store, error) {
	if _, err := os.Stat(path); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, ErrLibraryNotFound
		}
		return nil, fmt.Errorf("open library database: %w", err)
	}
	// mode=ro opens the file read-only; query_only also rejects writes on the connection.
	dsn := (&url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro&_pragma=query_only(1)"}).String()
	// The registered SQLite driver opens its connection on the first query.
	db, _ := sql.Open("sqlite", dsn)
	db.SetMaxOpenConns(1)

	current, latest, err := sqlite.Versions(ctx, db, migrations.FS)
	if err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("open library database: %w", err)
	}
	if current != latest {
		_ = db.Close()
		return nil, fmt.Errorf("%w: database is at version %d, expected %d", ErrLibrarySchemaMismatch, current, latest)
	}
	return &Store{path: path, db: db, queries: librarydb.New(db)}, nil
}
