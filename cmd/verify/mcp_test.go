package main_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	verify "github.com/ktsu2i/glint/cmd/verify"
)

// TestMain lets the test binary stand in for `Glint mcp`, so callMCP can start
// a real MCP server over stdio without building the app.
func TestMain(m *testing.M) {
	if os.Getenv("GLINT_VERIFY_TEST_MCP") != "" {
		serveFakeMCP()
		return
	}
	os.Exit(m.Run())
}

func serveFakeMCP() {
	server := mcpsdk.NewServer(&mcpsdk.Implementation{Name: "fake-glint", Version: "test"}, nil)
	type echoInput struct {
		Word string `json:"word,omitempty"`
	}
	type echoOutput struct {
		Word string `json:"word"`
		Home string `json:"home"`
	}
	mcpsdk.AddTool(server, &mcpsdk.Tool{Name: "echo"}, func(_ context.Context, _ *mcpsdk.CallToolRequest, in echoInput) (*mcpsdk.CallToolResult, echoOutput, error) {
		return nil, echoOutput{Word: in.Word, Home: os.Getenv("HOME")}, nil
	})
	empty := &mcpsdk.Tool{Name: "text", InputSchema: map[string]any{"type": "object"}}
	server.AddTool(empty, func(context.Context, *mcpsdk.CallToolRequest) (*mcpsdk.CallToolResult, error) {
		return &mcpsdk.CallToolResult{Content: []mcpsdk.Content{
			&mcpsdk.TextContent{Text: "first"},
			&mcpsdk.ImageContent{MIMEType: "image/png"},
			&mcpsdk.TextContent{Text: "second"},
		}}, nil
	})
	fail := &mcpsdk.Tool{Name: "fail", InputSchema: map[string]any{"type": "object"}}
	server.AddTool(fail, func(context.Context, *mcpsdk.CallToolRequest) (*mcpsdk.CallToolResult, error) {
		return &mcpsdk.CallToolResult{IsError: true, Content: []mcpsdk.Content{&mcpsdk.TextContent{Text: "access is off"}}}, nil
	})
	_ = server.Run(context.Background(), &mcpsdk.StdioTransport{})
}

func fakeMCPPaths(t *testing.T) verify.Paths {
	t.Helper()
	p := testPaths(t)
	executable, err := os.Executable()
	require.NoError(t, err)
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	writeScript(t, p.Binary(), `GLINT_VERIFY_TEST_MCP=1 exec "`+executable+`" "$@"`)
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Database()), 0o700))
	require.NoError(t, os.WriteFile(p.Database(), nil, 0o600))
	return p
}

func TestCallMCPChecksArgumentsAndInstance(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	assert.ErrorContains(t, verify.CallMCP(ctx, p, nil), "usage: mcp")
	assert.ErrorContains(t, verify.CallMCP(ctx, p, []string{"a", "{}", "c"}), "usage: mcp")
	for _, arguments := range []string{"not json", "[]", "null"} {
		assert.ErrorContains(t, verify.CallMCP(ctx, p, []string{"echo", arguments}), "must be a JSON object")
	}
	assert.ErrorIs(t, verify.CallMCP(ctx, p, []string{"list_books"}), verify.ErrNotRunning)

	require.NoError(t, os.MkdirAll(filepath.Dir(p.Database()), 0o700))
	require.NoError(t, os.WriteFile(p.Database(), nil, 0o600))
	assert.ErrorContains(t, verify.CallMCP(ctx, p, []string{"list_books"}), "start the MCP server")
}

func TestCallMCPPrintsToolResults(t *testing.T) {
	p := fakeMCPPaths(t)
	ctx := t.Context()
	require.NoError(t, verify.CallMCP(ctx, p, []string{"echo", `{"word":"hi"}`}))

	output, err := verify.RunMCPTool(ctx, p, "echo", map[string]any{"word": "hi"})
	require.NoError(t, err)
	assert.JSONEq(t, `{"word":"hi","home":"`+p.Home()+`"}`, output)

	output, err = verify.RunMCPTool(ctx, p, "text", nil)
	require.NoError(t, err)
	assert.Equal(t, "first\nsecond", output)

	_, err = verify.RunMCPTool(ctx, p, "fail", nil)
	assert.ErrorContains(t, err, "fail answered with an error: access is off")

	_, err = verify.RunMCPTool(ctx, p, "missing", nil)
	assert.ErrorContains(t, err, "call missing:")
}
