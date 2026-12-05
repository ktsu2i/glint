import { describe, expect, it, vi } from "vite-plus/test";

const api = vi.hoisted(() => ({ setWindowControlsVisible: vi.fn() }));
vi.mock("../api", () => api);

import { showWindowControls } from "./windowControls";

describe("showWindowControls", () => {
  it("ignores a failure to change the window controls", async () => {
    api.setWindowControlsVisible.mockRejectedValue(new Error("no window"));

    showWindowControls(false);
    await Promise.resolve();

    expect(api.setWindowControlsVisible).toHaveBeenCalledWith(false);
  });
});
