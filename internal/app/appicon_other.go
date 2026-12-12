//go:build !darwin || !cgo

package app

// noIconSurface leaves the icon alone where AppKit is not available.
type noIconSurface struct{}

func (noIconSurface) SetDockIcon([]byte) {}

func (noIconSurface) SetBundleIcon(string, []byte) error { return nil }

// NewAccentAppIcon does nothing outside macOS builds with cgo.
func NewAccentAppIcon() *AccentAppIcon {
	return newAccentAppIcon(noIconSurface{}, "")
}
