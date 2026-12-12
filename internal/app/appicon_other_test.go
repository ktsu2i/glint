//go:build !darwin || !cgo

package app_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/ktsu2i/glint/internal/app"
)

func TestNoIconSurfaceLeavesTheIconAlone(t *testing.T) {
	app.NoIconSurface.SetDockIcon([]byte("png"))

	assert.NoError(t, app.NoIconSurface.SetBundleIcon("/Applications/Glint.app", []byte("png")))
}
