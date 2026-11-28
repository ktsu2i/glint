package books

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// ErrInvalidPDF reports a file that does not start with a PDF header.
var ErrInvalidPDF = errors.New("selected file does not contain a PDF header")

func inspectPDF(path string) (string, os.FileInfo, error) {
	if !strings.EqualFold(filepath.Ext(path), ".pdf") {
		return "", nil, errors.New("selected file is not a PDF")
	}
	file, err := os.Open(path)
	if err != nil {
		return "", nil, fmt.Errorf("open selected PDF: %w", err)
	}
	defer func() { _ = file.Close() }()
	header := make([]byte, 5)
	if _, err := io.ReadFull(file, header); err != nil {
		return "", nil, fmt.Errorf("read selected PDF: %w", err)
	}
	if string(header) != "%PDF-" {
		return "", nil, ErrInvalidPDF
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return "", nil, fmt.Errorf("rewind selected PDF: %w", err)
	}
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", nil, fmt.Errorf("hash selected PDF: %w", err)
	}
	info, err := file.Stat()
	if err != nil {
		return "", nil, fmt.Errorf("inspect selected PDF: %w", err)
	}
	return hex.EncodeToString(hash.Sum(nil)), info, nil
}

func fileExists(path string) bool {
	if path == "" {
		return false
	}
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}
