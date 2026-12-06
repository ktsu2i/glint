package main

import (
	"context"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/mxschmitt/playwright-go"
)

const (
	HostCommand = hostCommand
)

var (
	AppAnswers         = appAnswers
	Build              = build
	CallMCP            = callMCP
	Dialog             = dialog
	Doctor             = doctor
	ErrNotRunning      = errNotRunning
	FindRepository     = findRepository
	FormatRows         = formatRows
	IsAlive            = isAlive
	Main               = main
	NewVerifier        = newVerifier
	PrintInfo          = printInfo
	PrintLogs          = printLogs
	Query              = query
	ReadInstance       = readInstance
	RemoveRunData      = removeRunData
	ResolvePaths       = resolvePaths
	UserConfigDir      = userConfigDir
	RoleSelector       = roleSelector
	RunCLI             = runCLI
	RunMCPTool         = runMCPTool
	RunQuery           = runQuery
	SendToHost         = sendToHost
	StaleReason        = staleReason
	StopInstance       = stopInstance
	StopInstanceWithin = stopInstanceWithin
	WaitForApp         = waitForApp
	WaitForHost        = waitForHost
	WriteInstance      = writeInstance
)

type (
	AppProcess = appProcess
	Host       = host
	HostReply  = hostReply
	Instance   = instance
	Paths      = paths
	Verifier   = verifier
)

func (p paths) Repo() string     { return p.repo }
func (p paths) State() string    { return p.state }
func (p paths) Binary() string   { return p.binary }
func (p paths) File() string     { return p.file }
func (p paths) Home() string     { return p.home }
func (p paths) Dialogs() string  { return p.dialogs }
func (p paths) AppLog() string   { return p.appLog }
func (p paths) HostLog() string  { return p.hostLog }
func (p paths) Database() string { return p.database }

func (p *paths) SetRepo(repo string)     { p.repo = repo }
func (p *paths) SetState(state string)   { p.state = state }
func (p *paths) SetBinary(binary string) { p.binary = binary }
func (p *paths) SetHome(home string)     { p.home = home }
func (p *paths) SetAppLog(appLog string) { p.appLog = appLog }

func NewHost(p paths, appPort int, appURL string, page playwright.Page) *host {
	return &host{paths: p, appPort: appPort, appURL: appURL, page: page}
}

func (h *host) SetPaths(p paths)                   { h.paths = p }
func (h *host) SetAppPort(port int)                { h.appPort = port }
func (h *host) App() *appProcess                   { return h.app }
func (h *host) SetApp(app *appProcess)             { h.app = app }
func (h *host) AddConsole(line string)             { h.console.add(line) }
func (h *host) StartApp(ctx context.Context) error { return h.startApp(ctx) }

func (h *host) Run(ctx context.Context, name string, args []string) (string, error) {
	return h.run(ctx, name, args)
}

func (h *host) Handler(logf func(string, ...any), shutdown context.CancelFunc) http.Handler {
	return h.handler(logf, shutdown)
}

func NewAppProcess(exited chan struct{}) *appProcess { return &appProcess{exited: exited} }

func (a *appProcess) Stop()                            { a.stop() }
func (a *appProcess) StopWithin(timeout time.Duration) { a.stopWithin(timeout) }
func (a *appProcess) ProcessState() *os.ProcessState   { return a.cmd.ProcessState }

func (v verifier) Run(ctx context.Context, args []string) error { return v.run(ctx, args) }

func (v verifier) RunHost(ctx context.Context, p paths) error { return v.runHost(ctx, p) }

func (v verifier) Start(ctx context.Context, p paths, args []string) error {
	return v.start(ctx, p, args)
}

func (v verifier) Executable() func() (string, error) { return v.executable }

func (v verifier) Listen() func(context.Context, string, string) (net.Listener, error) {
	return v.listen
}

func (v *verifier) SetExecutable(executable func() (string, error)) { v.executable = executable }

func (v *verifier) SetListen(listen func(context.Context, string, string) (net.Listener, error)) {
	v.listen = listen
}

func (v *verifier) SetInstall(install func(...*playwright.RunOptions) error) { v.install = install }

func (v *verifier) SetRunDriver(runDriver func(...*playwright.RunOptions) (*playwright.Playwright, error)) {
	v.runDriver = runDriver
}

func (v *verifier) SetStopDriver(stopDriver func(*playwright.Playwright) error) {
	v.stopDriver = stopDriver
}

func (v *verifier) SetStartApp(startApp func(*host, context.Context) error) { v.startApp = startApp }
