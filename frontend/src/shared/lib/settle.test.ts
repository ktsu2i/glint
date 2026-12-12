import { describe, expect, it } from "vite-plus/test";
import { settle } from "./settle";

describe("settle", () => {
  it("resolves with the value or the reason", async () => {
    const failure = new Error("offline");
    await expect(settle(Promise.resolve(1))).resolves.toEqual({ ok: true, value: 1 });
    await expect(settle(Promise.reject(failure))).resolves.toEqual({ ok: false, reason: failure });
  });
});
