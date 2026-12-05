import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { OutlineList } from "./OutlineList";

describe("OutlineList", () => {
  it("names untitled entries and only lets entries with a page be chosen", () => {
    const onSelect = vi.fn();
    render(
      <I18nProvider initialLanguage="en">
        <OutlineList
          nodes={[
            {
              title: "",
              pageNumber: 3,
              children: [{ title: "No page", pageNumber: null, children: [] }],
            },
          ]}
          parentPath=""
          depth={0}
          activeKey="0"
          onSelect={onSelect}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "(Untitled)3" }));
    expect(onSelect).toHaveBeenCalledWith(3);
    expect(screen.getByRole("button", { name: "No page" }).hasAttribute("disabled")).toBe(true);
  });
});
