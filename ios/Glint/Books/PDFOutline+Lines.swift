import PDFKit

/// A line of a table of contents, for either format.
nonisolated struct ContentsLine: Identifiable, Hashable, Sendable {
    let id: Int
    let title: String
    let depth: Int
    /// The page of a PDF; 0 in an EPUB.
    var page = 0
    /// The target of an EPUB; empty in a PDF.
    var href = ""
}

nonisolated extension PDFDocument {
    func contentsLines() -> [ContentsLine] {
        var lines: [ContentsLine] = []
        func visit(_ node: PDFOutline, depth: Int) {
            for index in 0..<node.numberOfChildren {
                guard let child = node.child(at: index) else { continue }
                let destination = child.destination ?? (child.action as? PDFActionGoTo)?.destination
                let title = SearchText.compact(child.label ?? "")
                if let page = destination?.page, !title.isEmpty {
                    lines.append(
                        ContentsLine(
                            id: lines.count, title: title, depth: depth,
                            page: self.index(for: page) + 1))
                }
                visit(child, depth: depth + 1)
            }
        }
        if let root = outlineRoot { visit(root, depth: 0) }
        return lines
    }
}

nonisolated extension [ContentsLine] {
    /// The headings that lead to a page, such as "Part One > Chapter 2".
    func headingPath(at page: Int) -> String {
        guard let last = lastIndex(where: { $0.page <= page }) else { return "" }
        var path = [self[last].title]
        var depth = self[last].depth
        for line in self[..<last].reversed() where line.depth < depth {
            path.insert(line.title, at: 0)
            depth = line.depth
        }
        return path.joined(separator: " > ")
    }
}
