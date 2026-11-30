package main_test

import (
	"context"
	"testing"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	glint "github.com/ktsu2i/glint"
)

func TestRunMCPServesTheLibraryUntilTheClientLeaves(t *testing.T) {
	testConfigDirectory(t)
	serverTransport, clientTransport := mcpsdk.NewInMemoryTransports()
	done := make(chan error, 1)
	go func() { done <- glint.RunMCP(t.Context(), serverTransport) }()

	client := mcpsdk.NewClient(&mcpsdk.Implementation{Name: "test-client", Version: "test"}, nil)
	session, err := client.Connect(t.Context(), clientTransport, nil)
	require.NoError(t, err)
	assert.Equal(t, "glint", session.InitializeResult().ServerInfo.Name)
	result, err := session.CallTool(t.Context(), &mcpsdk.CallToolParams{Name: "list_books"})
	require.NoError(t, err)
	assert.True(t, result.IsError, "no library exists before the app first runs")

	require.NoError(t, session.Close())
	require.NoError(t, <-done)
}

func TestRunMCPStopsWhenCancelled(t *testing.T) {
	testConfigDirectory(t)
	ctx, cancel := context.WithCancel(t.Context())
	serverTransport, _ := mcpsdk.NewInMemoryTransports()
	done := make(chan error, 1)
	go func() { done <- glint.RunMCP(ctx, serverTransport) }()
	cancel()
	assert.NoError(t, <-done)
}

func TestRunMCPReportsUnavailableConfigurationDirectory(t *testing.T) {
	t.Setenv("HOME", "")
	t.Setenv("XDG_CONFIG_HOME", "")
	serverTransport, _ := mcpsdk.NewInMemoryTransports()
	assert.ErrorContains(t, glint.RunMCP(t.Context(), serverTransport), "resolve user config directory")
}
