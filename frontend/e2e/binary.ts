import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Where globalSetup builds the server-mode binary with scripted dialogs.
 * GLINT_E2E_BINARY points the tests at an existing build instead.
 */
export const binaryPath =
  process.env["GLINT_E2E_BINARY"] ?? join(tmpdir(), "glint-e2e-bin", "glint");
