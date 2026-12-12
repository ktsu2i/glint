//go:build !darwin || !cgo

package app

// NoIconSurface is the surface NewAccentAppIcon uses where AppKit is missing.
var NoIconSurface iconSurface = noIconSurface{}
