import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where globalSetup builds the binary, unless GLINT_E2E_BINARY points to an existing one. */
export const binaryPath =
  process.env["GLINT_E2E_BINARY"] ?? join(tmpdir(), "glint-e2e-bin", "glint");
