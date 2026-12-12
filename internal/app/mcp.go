package app

import (
	"fmt"
	"os"
	"path/filepath"
)

// MCPCommand is what an AI client runs to start Glint's MCP server.
type MCPCommand struct {
	Path string   `json:"path"`
	Args []string `json:"args"`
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
