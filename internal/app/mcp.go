package app

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/ktsu2i/glint/internal/settings"
)

type MCPSettings struct {
	Enabled bool `json:"enabled"`
}

// MCPCommand is what an AI client runs to start Glint's MCP server.
type MCPCommand struct {
	Path string   `json:"path"`
	Args []string `json:"args"`
}

func (s *SettingsService) GetMCPSettings() (MCPSettings, error) {
	if !s.ready() {
		return MCPSettings{}, errNotReady
	}
	saved, err := s.settings.GetMCP(s.ctx)
	if err != nil {
		return MCPSettings{}, err
	}
	return MCPSettings{Enabled: saved.Enabled}, nil
}

func (s *SettingsService) SaveMCPSettings(request MCPSettings) (MCPSettings, error) {
	if !s.ready() {
		return MCPSettings{}, errNotReady
	}
	saved, err := s.settings.SaveMCP(s.ctx, settings.MCPSettings{Enabled: request.Enabled})
	if err != nil {
		return MCPSettings{}, err
	}
	return MCPSettings{Enabled: saved.Enabled}, nil
}

// GetMCPCommand returns the running binary, so the command stays right wherever Glint.app is.
func (s *SettingsService) GetMCPCommand() (MCPCommand, error) {
	path, err := s.executable()
	if err != nil {
		return MCPCommand{}, fmt.Errorf("find the Glint executable: %w", err)
	}
	if resolved, err := filepath.EvalSymlinks(path); err == nil {
		path = resolved
	}
	return MCPCommand{Path: path, Args: []string{"mcp"}}, nil
}

func defaultExecutable() (string, error) {
	return os.Executable()
}
