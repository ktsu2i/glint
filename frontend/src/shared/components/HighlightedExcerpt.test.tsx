import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HighlightedExcerpt } from "./HighlightedExcerpt";

describe("HighlightedExcerpt", () => {
  it("marks every term of the query, whatever its case", () => {
    const { container } = render(<HighlightedExcerpt text="Go and go again" query=" go  again " />);

    expect([...container.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual([
      "Go",
      "go",
      "again",
    ]);
  });

  it("shows the text as it is for a blank query", () => {
    const { container } = render(<HighlightedExcerpt text="plain text" query="   " />);

    expect(container.innerHTML).toBe("plain text");
  });
});
