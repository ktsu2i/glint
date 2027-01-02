import Foundation

/// The readable text of an EPUB section and its first heading. Follows
/// xhtmlToPlainText in internal/books/epub.go.
nonisolated struct HTMLText {
    private(set) var text = ""
    private(set) var heading = ""

    private static let blocks: Set<String> = [
        "p", "div", "section", "article", "header", "footer", "h1", "h2", "h3", "h4", "h5", "h6",
        "li", "ul", "ol", "blockquote", "pre", "table", "tr", "td", "th", "figure", "figcaption",
        "hr", "br",
    ]

    init(_ markup: String) {
        var output = ""
        var headingText = ""
        var openHeading: String?
        var rest = Substring(markup)

        func breakLine() {
            if let last = output.last, last != "\n" { output.append("\n") }
        }
        func add(_ raw: Substring, decoding: Bool = true) {
            let value = decoding ? Self.decoded(raw) : String(raw)
            output += value
            if openHeading != nil { headingText += value }
        }

        while let open = rest.firstIndex(of: "<") {
            add(rest[..<open])
            rest = rest[open...]
            if rest.hasPrefix("<!--") {
                rest = Self.after("-->", in: rest)
                continue
            }
            if rest.hasPrefix("<![CDATA[") {
                let body = rest.dropFirst(9)
                let end = body.range(of: "]]>")
                add(body[..<(end?.lowerBound ?? body.endIndex)], decoding: false)
                rest = end.map { body[$0.upperBound...] } ?? ""
                continue
            }
            guard let close = Self.tagEnd(rest) else {
                rest = ""
                break
            }
            let tag = rest[rest.index(after: rest.startIndex)..<close]
            rest = rest[rest.index(after: close)...]
            let isEnd = tag.hasPrefix("/")
            let isEmpty = tag.hasSuffix("/")
            let name = tag.drop { $0 == "/" }.prefix { $0.isLetter || $0.isNumber }.lowercased()
            if !isEnd, !isEmpty, name == "script" || name == "style" {
                let end = rest.range(of: "</\(name)", options: .caseInsensitive)
                rest = end.map { rest[$0.lowerBound...] } ?? ""
                continue
            }
            if Self.blocks.contains(name) { breakLine() }
            if isEnd, name == openHeading {
                openHeading = nil
                heading = SearchText.compact(headingText)
            } else if !isEnd, !isEmpty, heading.isEmpty, openHeading == nil,
                ["h1", "h2", "h3"].contains(name)
            {
                openHeading = name
                headingText = ""
            }
        }
        add(rest)
        text = Self.normalized(output)
    }

    private static func after(_ mark: String, in text: Substring) -> Substring {
        text.range(of: mark).map { text[$0.upperBound...] } ?? ""
    }

    /// The closing bracket of the tag at the start, skipping those in quoted attributes.
    private static func tagEnd(_ text: Substring) -> Substring.Index? {
        var quote: Character?
        for index in text.indices {
            let character = text[index]
            if let open = quote {
                if character == open { quote = nil }
            } else if character == "\"" || character == "'" {
                quote = character
            } else if character == ">" {
                return index
            }
        }
        return nil
    }

    static func decoded(_ text: Substring) -> String {
        guard text.contains("&") else { return String(text) }
        return String(text).replacing(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/) { match in
            let name = match.1
            let code: UInt32? =
                if name.hasPrefix("#x") || name.hasPrefix("#X") {
                    UInt32(name.dropFirst(2), radix: 16)
                } else if name.hasPrefix("#") {
                    UInt32(name.dropFirst())
                } else {
                    name == "apos" ? 39 : HTMLEntities.codePoints[String(name)]
                }
            return code.flatMap(Unicode.Scalar.init).map { String(Character($0)) }
                ?? String(match.0)
        }
    }

    private static func normalized(_ text: String) -> String {
        text.replacing("\r", with: "").split(separator: "\n")
            .map { $0.split { $0 == " " || $0 == "\t" }.joined(separator: " ") }
            .filter { !$0.isEmpty }
            .joined(separator: "\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
