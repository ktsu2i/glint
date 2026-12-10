//go:build (!darwin || !cgo) && !verify

package app

var ShowMessageDialog = showMessageDialog
