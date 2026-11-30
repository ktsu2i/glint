package settings

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const mcpEnabledSettingKey = "mcp.enabled"

// MCPSettings controls whether AI clients may read the library through the MCP server.
type MCPSettings struct {
	Enabled bool
}

// GetMCP defaults to enabled: the server only runs after the user registers it with a client.
func (manager *Manager) GetMCP(ctx context.Context) (MCPSettings, error) {
	value, err := manager.store.Setting(ctx, mcpEnabledSettingKey)
	if err != nil {
		return MCPSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return MCPSettings{Enabled: true}, nil
	}
	enabled, err := strconv.ParseBool(value)
	if err != nil {
		return MCPSettings{}, fmt.Errorf("invalid saved MCP setting %q", value)
	}
	return MCPSettings{Enabled: enabled}, nil
}

func (manager *Manager) SaveMCP(ctx context.Context, request MCPSettings) (MCPSettings, error) {
	if err := manager.store.SaveSetting(ctx, mcpEnabledSettingKey, strconv.FormatBool(request.Enabled)); err != nil {
		return MCPSettings{}, err
	}
	return request, nil
}
