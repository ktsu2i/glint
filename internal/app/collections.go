package app

import "fmt"

func (s *BooksService) ListCollections() ([]Collection, error) {
	collections, err := s.books.ListCollections(s.context())
	if err != nil {
		return nil, err
	}
	output := make([]Collection, len(collections))
	for i, collection := range collections {
		output[i] = toCollection(collection)
	}
	return output, nil
}

func (s *BooksService) CreateCollection(name string) (Collection, error) {
	collection, err := s.books.CreateCollection(s.context(), name)
	if err != nil {
		return Collection{}, s.bookError(err)
	}
	return toCollection(collection), nil
}

func (s *BooksService) RenameCollection(id int64, name string) error {
	if err := s.books.RenameCollection(s.context(), id, name); err != nil {
		return s.bookError(err)
	}
	return nil
}

// RemoveCollection asks for confirmation and reports whether the collection
// was removed. Its books stay in the library.
func (s *BooksService) RemoveCollection(id int64) (bool, error) {
	if !s.ready() {
		return false, errNotReady
	}
	collection, err := s.books.GetCollection(s.ctx, id)
	if err != nil {
		return false, s.bookError(err)
	}
	confirmed, err := s.dialogs.confirm(s.ctx, confirmation{
		title: s.text.text(s.ctx, "Delete collection", "コレクションを削除"),
		message: s.text.text(s.ctx,
			fmt.Sprintf("Delete the collection “%s”?\nIts books will stay in the library.", collection.Name),
			fmt.Sprintf("コレクション「%s」を削除しますか？\n中の本は本棚に残ります。", collection.Name),
		),
		accept:      s.text.text(s.ctx, "Delete", "削除"),
		cancel:      s.text.text(s.ctx, "Cancel", "キャンセル"),
		destructive: true,
	})
	if err != nil {
		return false, fmt.Errorf("confirm collection removal: %w", err)
	}
	if !confirmed {
		return false, nil
	}
	if err := s.books.RemoveCollection(s.ctx, id); err != nil {
		return false, s.bookError(err)
	}
	return true, nil
}

func (s *BooksService) AddBookToCollection(id int64, bookID string) error {
	if err := s.books.AddBookToCollection(s.context(), id, bookID); err != nil {
		return s.bookError(err)
	}
	return nil
}

func (s *BooksService) RemoveBookFromCollection(id int64, bookID string) error {
	if err := s.books.RemoveBookFromCollection(s.context(), id, bookID); err != nil {
		return s.bookError(err)
	}
	return nil
}
