import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { usePageInput } from "./usePageInput";

describe("usePageInput", () => {
  it("does not edit or turn pages before the document has pages", () => {
    const setPageNumber = vi.fn();
    const { result } = renderHook(() => usePageInput(1, 0, setPageNumber));

    act(() => result.current.start());
    expect(result.current.editing).toBe(false);

    act(() => result.current.setValue("5"));
    act(() => result.current.finish());
    expect(setPageNumber).not.toHaveBeenCalled();
    expect(result.current.value).toBe("1");
  });
});
