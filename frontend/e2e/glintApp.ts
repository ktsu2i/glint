import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

const startupTimeoutMs = 30_000;
const shutdownTimeoutMs = 10_000;

type Dialog = { kind: "open-file" | "confirm"; title: string };

/** One server-mode Glint on a fresh temporary HOME, so tests never touch the real library. */
export class GlintApp {
  readonly url: string;
  readonly #binary: string;
  readonly #root: string;
  readonly #port: number;
  readonly #logPath: string;
  #process: ChildProcess | undefined;
  #exited: Promise<void> = Promise.resolve();

  private constructor(binary: string, root: string, port: number, logPath: string) {
    this.#binary = binary;
    this.#root = root;
    this.#port = port;
    this.#logPath = logPath;
    this.url = `http://localhost:${port}`;
  }

  static async start(binary: string, logPath: string): Promise<GlintApp> {
    const root = await mkdtemp(join(tmpdir(), "glint-e2e-"));
    await mkdir(join(root, "home"));
    await mkdir(join(root, "dialogs"));
    const app = new GlintApp(binary, root, await freePort(), logPath);
    try {
      await app.#launch();
    } catch (error) {
      await app.dispose();
      throw error;
    }
    return app;
  }

  /** os.UserConfigDir of the app. XDG_CONFIG_HOME is set explicitly because CI sets it to the real home. */
  get #configDir(): string {
    const home = join(this.#root, "home");
    return process.platform === "darwin"
      ? join(home, "Library", "Application Support")
      : join(home, ".config");
  }

  get databasePath(): string {
    return join(this.#configDir, "Glint", "library.sqlite3");
  }

  /** Answers the next native file dialog with one or more paths. */
  async answerOpenFile(...paths: string[]): Promise<void> {
    await writeFile(join(this.#root, "dialogs", "open-file"), paths.join("\n"));
  }

  /** Answers the next native confirmation. */
  async answerConfirm(answer: "accept" | "cancel"): Promise<void> {
    await writeFile(join(this.#root, "dialogs", "confirm"), answer);
  }

  /** The last native dialog the app showed, or undefined if none was shown. */
  async lastDialog(): Promise<Dialog | undefined> {
    let text: string;
    try {
      text = await readFile(join(this.#root, "dialogs", "last-dialog"), "utf8");
    } catch {
      return undefined;
    }
    const [kind = "", title = ""] = text.split("\n");
    if (kind !== "open-file" && kind !== "confirm") {
      throw new Error(`unexpected dialog kind ${JSON.stringify(kind)}`);
    }
    return { kind, title };
  }

  /** The last link the app opened in the default browser, or undefined if none. */
  async openedUrl(): Promise<string | undefined> {
    try {
      return (await readFile(join(this.#root, "dialogs", "opened-url"), "utf8")).trim();
    } catch {
      return undefined;
    }
  }

  /** Runs a read-only query against the app's SQLite database. */
  sql(query: string, ...params: SQLInputValue[]): Record<string, unknown>[] {
    const db = new DatabaseSync(this.databasePath, { readOnly: true });
    try {
      return db.prepare(query).all(...params);
    } finally {
      db.close();
    }
  }

  /** Restarts the app on the same data and port, like quitting and reopening it. */
  async restart(): Promise<void> {
    await this.#stop();
    await this.#launch();
  }

  async dispose(): Promise<void> {
    await this.#stop();
    await rm(this.#root, { recursive: true, force: true });
  }

  async #launch(): Promise<void> {
    const log = createWriteStream(this.#logPath, { flags: "a" });
    const child = spawn(this.#binary, [], {
      cwd: this.#root,
      env: {
        ...process.env,
        HOME: join(this.#root, "home"),
        XDG_CONFIG_HOME: this.#configDir,
        WAILS_SERVER_PORT: String(this.#port),
        GLINT_VERIFY_DIALOGS: join(this.#root, "dialogs"),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.pipe(log);
    child.stderr.pipe(log);
    this.#process = child;
    let exited = false;
    this.#exited = new Promise((resolve) => {
      child.once("exit", () => {
        exited = true;
        log.end();
        resolve();
      });
    });
    await waitForApp(this.url, Date.now() + startupTimeoutMs, () => exited, this.#logPath);
  }

  /** Asks the app to shut down so it closes the database, then kills it if it hangs. */
  async #stop(): Promise<void> {
    const child = this.#process;
    if (child === undefined) {
      return;
    }
    this.#process = undefined;
    if (child.exitCode !== null || child.signalCode !== null) {
      await this.#exited;
      return;
    }
    child.kill("SIGTERM");
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, shutdownTimeoutMs);
    await this.#exited;
    clearTimeout(timer);
  }
}

async function waitForApp(
  url: string,
  deadline: number,
  hasExited: () => boolean,
  logPath: string,
): Promise<void> {
  if (hasExited()) {
    throw new Error(`Glint exited during startup. See ${logPath}`);
  }
  if (await answers(url)) {
    return;
  }
  if (Date.now() >= deadline) {
    throw new Error(`Glint did not answer within ${startupTimeoutMs / 1000}s. See ${logPath}`);
  }
  await delay(200);
  await waitForApp(url, deadline, hasExited, logPath);
}

async function answers(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url}/`, { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address === null || typeof address === "string") {
          reject(new Error("unexpected server address"));
          return;
        }
        resolve(address.port);
      });
    });
  });
}
