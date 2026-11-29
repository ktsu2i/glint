import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { binaryPath } from "./binary";

const repo = fileURLToPath(new URL("../..", import.meta.url));

/** Builds bindings, the production frontend (so its CSP applies), and the binary, unless GLINT_E2E_BINARY is set. */
export default function globalSetup(): void {
  if (process.env["GLINT_E2E_BINARY"] !== undefined) {
    return;
  }
  const steps: [string, string[]][] = [
    ["go", ["tool", "wails3", "generate", "bindings", "-ts", "-i"]],
    ["pnpm", ["--dir", "frontend", "run", "build"]],
    ["go", ["build", "-tags", "server verify", "-o", binaryPath, "."]],
  ];
  for (const [command, args] of steps) {
    try {
      execFileSync(command, args, { cwd: repo, stdio: "pipe" });
    } catch (error) {
      // execFileSync puts the captured output on the error; show it only on failure.
      const output = error instanceof Error && "output" in error ? String(error.output) : "";
      throw new Error(`${command} ${args.join(" ")} failed\n${output}`, { cause: error });
    }
  }
}
