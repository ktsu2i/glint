package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// callMCP runs the built binary as `Glint mcp` on the instance's data, the way
// an AI client starts it, and prints the result of one tool call.
func callMCP(ctx context.Context, p paths, args []string) error {
	if len(args) == 0 || len(args) > 2 {
		return errors.New("usage: mcp <tool> [json arguments]")
	}
	var arguments map[string]any
	if len(args) == 2 {
		if err := json.Unmarshal([]byte(args[1]), &arguments); err != nil || arguments == nil {
			return errors.New("the arguments must be a JSON object, e.g. '{\"book_id\":\"…\"}'")
		}
	}
	if _, err := os.Stat(p.database); err != nil {
		return errNotRunning
	}
	output, err := runMCPTool(ctx, p, args[0], arguments)
	if err != nil {
		return err
	}
	fmt.Println(output)
	return nil
}

func runMCPTool(ctx context.Context, p paths, tool string, arguments map[string]any) (string, error) {
	cmd := exec.CommandContext(ctx, p.binary, "mcp")
	cmd.Dir = p.state
	cmd.Env = append(os.Environ(), "HOME="+p.home, "XDG_CONFIG_HOME="+p.config)
	client := mcpsdk.NewClient(&mcpsdk.Implementation{Name: "glint-verify", Version: "dev"}, nil)
	session, err := client.Connect(ctx, &mcpsdk.CommandTransport{Command: cmd}, nil)
	if err != nil {
		return "", fmt.Errorf("start the MCP server: %w", err)
	}
	defer func() { _ = session.Close() }()
	result, err := session.CallTool(ctx, &mcpsdk.CallToolParams{Name: tool, Arguments: arguments})
	if err != nil {
		return "", fmt.Errorf("call %s: %w", tool, err)
	}
	if result.IsError {
		return "", fmt.Errorf("%s answered with an error: %s", tool, contentText(result.Content))
	}
	if result.StructuredContent == nil {
		return contentText(result.Content), nil
	}
	data, err := json.MarshalIndent(result.StructuredContent, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode the result of %s: %w", tool, err)
	}
	return string(data), nil
}

func contentText(content []mcpsdk.Content) string {
	texts := make([]string, 0, len(content))
	for _, c := range content {
		if text, ok := c.(*mcpsdk.TextContent); ok {
			texts = append(texts, text.Text)
		}
	}
	return strings.Join(texts, "\n")
}
