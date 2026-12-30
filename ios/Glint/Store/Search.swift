import Foundation

/// Full-text search over the pages and sections of books. Follows the ranking of
/// internal/library/segments.go: trigram FTS5 for terms of three characters or more,
/// LIKE for shorter ones, and a bonus for the whole phrase.
nonisolated extension LibraryStore {
    func saveSegments(_ segments: [BookSegment], of bookID: String, total: Int) throws {
        let now = Self.timestamp()
        try database.transaction {
            try database.run(
                "UPDATE books SET page_count = ?, updated_at = ? WHERE id = ?", [total, now, bookID])
            for segment in segments {
                try database.run(
                    """
                    INSERT INTO book_segments
                        (book_id, ordinal, kind, location, heading_path, text, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (book_id, ordinal) DO UPDATE SET
                        kind = excluded.kind, location = excluded.location,
                        heading_path = excluded.heading_path, text = excluded.text,
                        updated_at = excluded.updated_at
                    """,
                    [
                        bookID, segment.ordinal, segment.kind, segment.location,
                        SearchText.compact(segment.heading), SearchText.normalized(segment.text), now,
                    ])
            }
        }
    }

    func segmentCount(of bookID: String) throws -> Int {
        try database.query("SELECT COUNT(*) FROM book_segments WHERE book_id = ?", [bookID]) {
            $0.int(0)
        }.first ?? 0
    }

    func search(_ query: String, in bookID: String, limit: Int = 100) throws -> [SegmentMatch] {
        let query = try SearchQuery(query)
        let ranked = try matches(query, bookID: bookID, limit: nil)
        return ranked.sorted(by: SearchHit.isBetter).prefix(limit).map(\.match)
    }

    func searchLibrary(_ query: String, pagesPerBook: Int = 3, limit: Int = 30) throws
        -> [LibraryMatch]
    {
        let query = try SearchQuery(query)
        let byBook = Dictionary(grouping: try matches(query, bookID: nil, limit: 5000), by: \.bookID)
        return byBook.map { bookID, hits in
            let best = hits.sorted(by: SearchHit.isBetter)
            return (
                score: hits.reduce(0) { $0 + $1.score },
                match: LibraryMatch(
                    bookID: bookID, total: hits.reduce(0) { $0 + $1.count },
                    segments: best.prefix(pagesPerBook).map(\.match))
            )
        }
        .sorted { ($0.score, $0.match.total, $1.match.bookID) > ($1.score, $1.match.total, $0.match.bookID) }
        .prefix(limit).map(\.match)
    }

    private func matches(_ query: SearchQuery, bookID: String?, limit: Int?) throws -> [SearchHit] {
        let long = query.terms.filter { $0.unicodeScalars.count >= 3 }
        let short = query.terms.filter { $0.unicodeScalars.count < 3 }
        var sql = "SELECT s.book_id, s.ordinal, s.heading_path, s.text FROM "
        var arguments: [any SQLBindable] = []
        if long.isEmpty {
            sql += "book_segments s WHERE 1 = 1"
        } else {
            sql += """
                book_segments_fts JOIN book_segments s ON s.id = book_segments_fts.rowid
                 WHERE book_segments_fts MATCH ?
                """
            arguments.append(
                long.map { "\"\($0.replacing("\"", with: "\"\""))\"" }.joined(separator: " AND "))
        }
        if let bookID {
            sql += " AND s.book_id = ?"
            arguments.append(bookID)
        }
        for term in short {
            // LIKE folds only ASCII case, so other scripts get both of their forms.
            let forms = Set([term, term.uppercased()])
            sql += " AND (" + forms.map { _ in "s.text LIKE ? ESCAPE '\\'" }.joined(separator: " OR ") + ")"
            arguments += forms.map { "%\(SearchText.escapedForLike($0))%" as any SQLBindable }
        }
        if let limit {
            sql += long.isEmpty ? " ORDER BY s.book_id, s.ordinal" : " ORDER BY rank"
            sql += " LIMIT ?"
            arguments.append(limit)
        }
        return try database.query(sql, arguments) { row in
            SearchHit(
                bookID: row.text(0), page: row.int(1), heading: row.text(2), text: row.text(3),
                query: query)
        }.compactMap(\.self)
    }
}

nonisolated struct SearchQuery {
    let phrase: String
    let terms: [String]

    init(_ raw: String) throws {
        phrase = SearchText.folded(
            SearchText.compact(
                raw.replacing("\0", with: " ").precomposedStringWithCompatibilityMapping))
        terms = phrase.split(separator: " ").map(String.init)
        guard !phrase.isEmpty, phrase.unicodeScalars.count <= 200, terms.count <= 12 else {
            throw LibraryError.invalidQuery
        }
    }
}

nonisolated private struct SearchHit {
    let bookID: String
    let page: Int
    let heading: String
    let count: Int
    let score: Int
    let excerpt: String

    init?(bookID: String, page: Int, heading: String, text: String, query: SearchQuery) {
        let compact = SearchText.compact(text)
        let folded = SearchText.folded(compact)
        var first: String.Index?
        var count = 0
        for term in query.terms {
            let ranges = folded.ranges(of: term)
            guard let start = ranges.first?.lowerBound else { return nil }
            first = min(first ?? start, start)
            count += ranges.count
        }
        let phrases = folded.ranges(of: query.phrase)
        first = phrases.first?.lowerBound ?? first
        self.bookID = bookID
        self.page = page
        self.heading = heading
        self.count = count
        score = count + phrases.count * 4
        let offset = first.map {
            folded.unicodeScalars.distance(from: folded.unicodeScalars.startIndex, to: $0)
        }
        excerpt = SearchText.excerpt(compact, around: offset ?? 0)
    }

    var match: SegmentMatch {
        SegmentMatch(page: page, heading: heading, excerpt: excerpt, count: count)
    }

    static func isBetter(_ a: SearchHit, _ b: SearchHit) -> Bool {
        a.score != b.score ? a.score > b.score : a.page < b.page
    }
}

nonisolated enum SearchText {
    static func normalized(_ text: String) -> String {
        text.replacing("\0", with: " ").precomposedStringWithCompatibilityMapping
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func compact(_ text: String) -> String {
        text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }

    /// Lowercases one scalar to one scalar, so offsets still fit the original text.
    static func folded(_ text: String) -> String {
        var result = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            let lower = scalar.properties.lowercaseMapping.unicodeScalars
            result.append(lower.count == 1 ? lower[lower.startIndex] : scalar)
        }
        return String(result)
    }

    static func escapedForLike(_ term: String) -> String {
        term.replacing("\\", with: "\\\\").replacing("%", with: "\\%").replacing("_", with: "\\_")
    }

    static func excerpt(_ text: String, around offset: Int, length: Int = 180) -> String {
        let scalars = Array(text.unicodeScalars)
        guard scalars.count > length else { return text }
        var start = max(0, offset - 55)
        let end = min(scalars.count, start + length)
        start = max(0, end - length)
        var view = String.UnicodeScalarView()
        view.append(contentsOf: scalars[start..<end])
        return (start > 0 ? "…" : "") + String(view) + (end < scalars.count ? "…" : "")
    }
}
