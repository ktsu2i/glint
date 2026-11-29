package assetserver_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/assetserver"
)

func TestRegisterAndServePDF(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sample.pdf")
	content := []byte("%PDF-1.7\nfixture")
	require.NoError(t, os.WriteFile(path, content, 0o600))

	server := assetserver.New()
	url := server.Register(path, "application/pdf")
	assert.True(t, strings.HasPrefix(url, assetserver.BookRoutePrefix))

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)

	assert.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, "application/pdf", response.Header().Get("Content-Type"))
	assert.Equal(t, string(content), response.Body.String())

	rangeRequest := httptest.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	rangeRequest.Header.Set("Range", "bytes=0-4")
	rangeResponse := httptest.NewRecorder()
	server.ServeHTTP(rangeResponse, rangeRequest)
	assert.Equal(t, http.StatusPartialContent, rangeResponse.Code)
	assert.Equal(t, "%PDF-", rangeResponse.Body.String())
}

func TestServeHTTPRejectsUnknownToken(t *testing.T) {
	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/book/unknown", nil)
	response := httptest.NewRecorder()
	assetserver.New().ServeHTTP(response, request)
	assert.Equal(t, http.StatusNotFound, response.Code)
}

func TestServeCover(t *testing.T) {
	server := assetserver.New()
	path := filepath.Join(t.TempDir(), "cover.png")
	require.NoError(t, os.WriteFile(path, []byte("image"), 0o600))
	route := server.Register(path, "image/png")
	require.True(t, strings.HasPrefix(route, assetserver.CoverRoutePrefix))

	reused := server.Register(path, "image/png")
	assert.Equal(t, route, reused)

	request := httptest.NewRequestWithContext(t.Context(), http.MethodHead, route, nil)
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	assert.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, "image/png", response.Header().Get("Content-Type"))
	assert.Equal(t, "private, max-age=3600", response.Header().Get("Cache-Control"))
	assert.Empty(t, response.Body.String())

	require.NoError(t, os.Remove(path))
	response = httptest.NewRecorder()
	server.ServeHTTP(response, request)
	assert.Equal(t, http.StatusGone, response.Code)
}

func TestServeHTTPRejectsInvalidRequests(t *testing.T) {
	server := assetserver.New()
	for _, test := range []struct {
		method string
		path   string
		status int
	}{
		{http.MethodPost, "/book/token", http.StatusMethodNotAllowed},
		{http.MethodGet, "/book/", http.StatusNotFound},
		{http.MethodGet, "/cover/token/extra", http.StatusNotFound},
		{http.MethodGet, "/other", http.StatusNotFound},
	} {
		t.Run(test.method+" "+test.path, func(t *testing.T) {
			request := httptest.NewRequestWithContext(t.Context(), test.method, test.path, nil)
			response := httptest.NewRecorder()
			server.ServeHTTP(response, request)
			assert.Equal(t, test.status, response.Code)
		})
	}
}

func TestServeFileReportsStatFailure(t *testing.T) {
	file, err := os.CreateTemp(t.TempDir(), "cover")
	require.NoError(t, err)
	require.NoError(t, file.Close())

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/cover/token", nil)
	response := httptest.NewRecorder()
	assetserver.ServeFile(response, request, file, "image/png")
	assert.Equal(t, http.StatusInternalServerError, response.Code)
}

func TestMiddlewareServesRegisteredFileBeforeFallback(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sample.pdf")
	content := []byte("%PDF-1.7\nfixture")
	require.NoError(t, os.WriteFile(path, content, 0o600))

	server := assetserver.New()
	url := server.Register(path, "application/pdf")

	frontend := http.HandlerFunc(func(response http.ResponseWriter, _ *http.Request) {
		response.Header().Set("Content-Type", "text/html")
		_, _ = response.Write([]byte("<html>frontend fallback</html>"))
	})
	handler := server.Middleware(frontend)

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)

	assert.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, "application/pdf", response.Header().Get("Content-Type"))
	assert.Equal(t, string(content), response.Body.String())
}

func TestMiddlewareDelegatesNonAssetRequests(t *testing.T) {
	frontend := http.HandlerFunc(func(response http.ResponseWriter, _ *http.Request) {
		response.WriteHeader(http.StatusTeapot)
	})
	handler := assetserver.New().Middleware(frontend)

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/assets/app.js", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)

	assert.Equal(t, http.StatusTeapot, response.Code)
}
