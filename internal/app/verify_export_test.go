//go:build verify

package app

const VerifyDialogsEnv = verifyDialogsEnv

func NewScriptedDialogs(dir string) Dialogs { return exportedDialogs{scriptedDialogs{dir: dir}} }

func TakeScriptedAnswer(dir, name string) (string, error) {
	return scriptedDialogs{dir: dir}.take(name)
}

func NewScriptedBrowser(dir string) Browser { return exportedBrowser{scriptedDialogs{dir: dir}} }
