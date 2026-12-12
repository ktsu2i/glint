package books

import (
	"context"
	"time"

	"github.com/ktsu2i/glint/internal/library"
)

func (s *Service) ListCollections(ctx context.Context) ([]library.Collection, error) {
	return s.library.ListCollections(ctx)
}

func (s *Service) GetCollection(ctx context.Context, id int64) (library.Collection, error) {
	return s.library.GetCollection(ctx, id)
}

func (s *Service) CreateCollection(ctx context.Context, name string) (library.Collection, error) {
	return s.library.CreateCollection(ctx, name, time.Now())
}

func (s *Service) RenameCollection(ctx context.Context, id int64, name string) error {
	return s.library.RenameCollection(ctx, id, name, time.Now())
}

// RemoveCollection deletes a collection. Its books stay in the library.
func (s *Service) RemoveCollection(ctx context.Context, id int64) error {
	return s.library.DeleteCollection(ctx, id)
}

func (s *Service) AddBookToCollection(ctx context.Context, id int64, bookID string) error {
	return s.library.AddBookToCollection(ctx, id, bookID, time.Now())
}

func (s *Service) RemoveBookFromCollection(ctx context.Context, id int64, bookID string) error {
	return s.library.RemoveBookFromCollection(ctx, id, bookID)
}
