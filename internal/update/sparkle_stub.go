//go:build !(darwin && sparkle)

package update

const Enabled = false

func Start() {}

func AutomaticallyChecks() bool { return false }

func SetAutomaticallyChecks(bool) {}

func CheckNow() {}
