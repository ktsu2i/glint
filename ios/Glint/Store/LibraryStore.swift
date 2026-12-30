import Foundation

/// Reads and writes the library database. Mirrors internal/library of the desktop app.
nonisolated final class LibraryStore: Sendable {
    let database: Database

    init(path: String, migrations: URL) throws {
        database = try Database(path: path)
        try Migrator.migrate(database, directory: migrations)
    }

    static func timestamp(_ date: Date = .now) -> String {
        date.formatted(.iso8601.year().month().day().time(includingFractionalSeconds: true))
    }

    // MARK: Books

    private static let bookColumns = """
        b.id, b.title, b.display_name, b.source_path, b.file_hash, b.format, b.page_count,
        b.cover_thumbnail_path, b.cover_thumbnail_status, b.imported_at, b.last_opened_at,
        COALESCE(r.page_number, 1), COALESCE(r.cfi, ''), COALESCE(r.binding_direction, 'ltr'),
        COALESCE(r.page_layout, '')
        """

    private static func book(_ row: Row) -> Book {
        Book(
            id: row.text(0), title: row.text(1), displayName: row.text(2), sourcePath: row.text(3),
            fileHash: row.text(4), format: BookFormat(rawValue: row.text(5)) ?? .pdf,
            pageCount: row.int(6), coverPath: row.text(7),
            coverStatus: CoverStatus(rawValue: row.text(8)) ?? .pending,
            importedAt: row.text(9), lastOpenedAt: row.text(10), lastPage: row.int(11),
            lastCFI: row.text(12), binding: BindingSide(rawValue: row.text(13)) ?? .leftToRight,
            pageLayout: PageLayout(rawValue: row.text(14)))
    }

    private func books(where condition: String, _ arguments: [any SQLBindable]) throws -> [Book] {
        try database.query(
            """
            SELECT \(Self.bookColumns) FROM books b
              LEFT JOIN book_reading_states r ON r.book_id = b.id
             WHERE \(condition)
            """, arguments, Self.book)
    }

    func allBooks() throws -> [Book] { try books(where: "1 = 1", []) }

    func book(_ id: String) throws -> Book {
        guard let book = try books(where: "b.id = ?", [id]).first else {
            throw LibraryError.bookNotFound
        }
        return book
    }

    func book(hash: String) throws -> Book? { try books(where: "b.file_hash = ?", [hash]).first }

    func insertBook(
        id: String, title: String, sourcePath: String, hash: String, format: BookFormat, size: Int
    ) throws {
        let now = Self.timestamp()
        try database.run(
            """
            INSERT INTO books (id, title, file_name, source_path, file_hash, format, size_bytes,
                               cover_thumbnail_status, imported_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            [
                id, title, (sourcePath as NSString).lastPathComponent, sourcePath, hash,
                format.rawValue, size, now, now,
            ])
    }

    /// Points a book at another file. A file with other content starts its text and cover over.
    func relink(id: String, title: String, sourcePath: String, hash: String, size: Int) throws {
        let old = try book(id)
        let now = Self.timestamp()
        try database.transaction {
            let changed = old.fileHash != hash
            try database.run(
                """
                UPDATE books SET title = ?, file_name = ?, source_path = ?, file_hash = ?,
                       size_bytes = ?, updated_at = ? WHERE id = ?
                """,
                [title, (sourcePath as NSString).lastPathComponent, sourcePath, hash, size, now, id])
            if changed {
                try database.run(
                    """
                    UPDATE books SET page_count = 0, cover_thumbnail_path = '',
                           cover_thumbnail_status = 'pending' WHERE id = ?
                    """, [id])
                try database.run("DELETE FROM book_segments WHERE book_id = ?", [id])
            }
        }
    }

    private func updateBook(_ id: String, _ assignment: String, _ values: [any SQLBindable]) throws {
        let changed = try database.run(
            "UPDATE books SET \(assignment), updated_at = ? WHERE id = ?",
            values + [Self.timestamp(), id])
        if changed == 0 { throw LibraryError.bookNotFound }
    }

    func markOpened(_ id: String) throws {
        try updateBook(id, "last_opened_at = ?", [Self.timestamp()])
    }

    func rename(_ id: String, to name: String) throws {
        try updateBook(
            id, "display_name = ?", [name.trimmingCharacters(in: .whitespacesAndNewlines)])
    }

    func setCover(_ id: String, path: String, status: CoverStatus) throws {
        try updateBook(
            id, "cover_thumbnail_path = ?, cover_thumbnail_status = ?", [path, status.rawValue])
    }

    func removeBook(_ id: String) throws {
        if try database.run("DELETE FROM books WHERE id = ?", [id]) == 0 {
            throw LibraryError.bookNotFound
        }
    }

    // MARK: Reading state

    func savePosition(_ id: String, page: Int, pageCount: Int, cfi: String) throws {
        guard page >= 1, pageCount >= 1, page <= pageCount, cfi.isEmpty || Self.isCFI(cfi) else {
            throw LibraryError.invalidPosition
        }
        try database.transaction {
            try updateBook(id, "page_count = ?", [pageCount])
            try saveState(id, ["page_number", "cfi"], [page, cfi])
        }
    }

    func saveBinding(_ id: String, _ binding: BindingSide) throws {
        try saveState(id, ["binding_direction"], [binding.rawValue])
    }

    func savePageLayout(_ id: String, _ layout: PageLayout) throws {
        try saveState(id, ["page_layout"], [layout.rawValue])
    }

    private func saveState(_ id: String, _ columns: [String], _ values: [any SQLBindable]) throws {
        let names = columns.joined(separator: ", ")
        let marks = columns.map { _ in "?" }.joined(separator: ", ")
        let updates = columns.map { "\($0) = excluded.\($0)" }.joined(separator: ", ")
        try database.run(
            """
            INSERT INTO book_reading_states (book_id, updated_at, \(names)) VALUES (?, ?, \(marks))
            ON CONFLICT (book_id) DO UPDATE SET updated_at = excluded.updated_at, \(updates)
            """, [id, Self.timestamp()] + values)
    }

    static func isCFI(_ value: String) -> Bool {
        value.utf8.count <= 4096 && value.hasPrefix("epubcfi(") && value.hasSuffix(")")
    }

    // MARK: Highlights

    private static func highlight(_ row: Row) throws -> Highlight {
        let rects = row.text(4)
        return Highlight(
            id: row.int64(0), page: row.int(1),
            color: HighlightColor(rawValue: row.text(2)) ?? .yellow, text: row.text(3),
            note: row.text(6),
            rects: rects.isEmpty
                ? [] : try JSONDecoder().decode([HighlightRect].self, from: Data(rects.utf8)),
            cfi: row.text(5))
    }

    func highlights(of bookID: String) throws -> [Highlight] {
        try database.query(
            """
            SELECT id, page_number, color, text, rects, cfi, note FROM book_highlights
             WHERE book_id = ? ORDER BY page_number, id
            """, [bookID], Self.highlight)
    }

    /// A highlight is placed by rectangles on a PDF page or by a CFI in an EPUB, never both.
    func addHighlight(
        to bookID: String, page: Int, color: HighlightColor, text: String,
        rects: [HighlightRect] = [], cfi: String = ""
    ) throws -> Highlight {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let isPlaced =
            cfi.isEmpty
            ? (1...1000).contains(rects.count) && rects.allSatisfy(Self.isOnPage)
            : rects.isEmpty && Self.isCFI(cfi)
        guard page >= 1, isPlaced, !text.isEmpty, text.unicodeScalars.count <= 10_000 else {
            throw LibraryError.invalidHighlight
        }
        let encoded = String(decoding: try JSONEncoder().encode(rects), as: UTF8.self)
        let id = try database.transaction {
            try database.run(
                """
                INSERT INTO book_highlights (book_id, page_number, color, text, rects, cfi, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, [bookID, page, color.rawValue, text, encoded, cfi, Self.timestamp()])
            return database.lastInsertedID
        }
        return Highlight(
            id: id, page: page, color: color, text: text, note: "", rects: rects, cfi: cfi)
    }

    private static func isOnPage(_ rect: HighlightRect) -> Bool {
        let slack = 1.000_001
        return rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0
            && rect.x + rect.width <= slack && rect.y + rect.height <= slack
    }

    func setHighlightColor(_ id: Int64, _ color: HighlightColor) throws {
        try database.run(
            "UPDATE book_highlights SET color = ? WHERE id = ?", [color.rawValue, id])
    }

    func setHighlightNote(_ id: Int64, _ note: String) throws {
        let note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        guard note.unicodeScalars.count <= 10_000 else { throw LibraryError.invalidNote }
        try database.run("UPDATE book_highlights SET note = ? WHERE id = ?", [note, id])
    }

    func removeHighlight(_ id: Int64) throws {
        try database.run("DELETE FROM book_highlights WHERE id = ?", [id])
    }

    // MARK: Bookmarks

    func bookmarks(of bookID: String) throws -> [Bookmark] {
        try database.query(
            """
            SELECT page_number, cfi, progress FROM book_bookmarks
             WHERE book_id = ? ORDER BY page_number, progress, created_at
            """, [bookID]
        ) { Bookmark(page: $0.int(0), cfi: $0.text(1), progress: $0.double(2)) }
    }

    func addBookmark(_ bookmark: Bookmark, to bookID: String) throws {
        guard bookmark.page >= 1, (0...1).contains(bookmark.progress),
            bookmark.cfi.isEmpty || Self.isCFI(bookmark.cfi)
        else { throw LibraryError.invalidBookmark }
        try database.run(
            """
            INSERT INTO book_bookmarks (book_id, page_number, cfi, progress, created_at)
            VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
            """, [bookID, bookmark.page, bookmark.cfi, bookmark.progress, Self.timestamp()])
    }

    func removeBookmark(_ bookmark: Bookmark, from bookID: String) throws {
        try database.run(
            "DELETE FROM book_bookmarks WHERE book_id = ? AND page_number = ? AND cfi = ?",
            [bookID, bookmark.page, bookmark.cfi])
    }

    // MARK: Collections

    func collections() throws -> [BookCollection] {
        var members: [Int64: [String]] = [:]
        for (id, book) in try database.query(
            "SELECT collection_id, book_id FROM collection_books ORDER BY added_at, book_id",
            [], { ($0.int64(0), $0.text(1)) })
        {
            members[id, default: []].append(book)
        }
        return try database.query("SELECT id, name FROM collections ORDER BY created_at, id") {
            BookCollection(id: $0.int64(0), name: $0.text(1), bookIDs: members[$0.int64(0)] ?? [])
        }
    }

    private func checkedName(_ name: String, except id: Int64) throws -> String {
        let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, name.unicodeScalars.count <= 100 else {
            throw LibraryError.invalidCollectionName
        }
        let taken = try database.query("SELECT id FROM collections WHERE name = ?", [name]) {
            $0.int64(0)
        }
        if taken.contains(where: { $0 != id }) { throw LibraryError.collectionNameTaken }
        return name
    }

    @discardableResult
    func createCollection(_ name: String) throws -> Int64 {
        let name = try checkedName(name, except: 0)
        let now = Self.timestamp()
        return try database.transaction {
            try database.run(
                "INSERT INTO collections (name, created_at, updated_at) VALUES (?, ?, ?)",
                [name, now, now])
            return database.lastInsertedID
        }
    }

    func renameCollection(_ id: Int64, to name: String) throws {
        try database.run(
            "UPDATE collections SET name = ?, updated_at = ? WHERE id = ?",
            [try checkedName(name, except: id), Self.timestamp(), id])
    }

    func removeCollection(_ id: Int64) throws {
        try database.run("DELETE FROM collections WHERE id = ?", [id])
    }

    func setMembership(of bookID: String, in id: Int64, _ isMember: Bool) throws {
        if isMember {
            try database.run(
                """
                INSERT INTO collection_books (collection_id, book_id, added_at) VALUES (?, ?, ?)
                ON CONFLICT DO NOTHING
                """, [id, bookID, Self.timestamp()])
        } else {
            try database.run(
                "DELETE FROM collection_books WHERE collection_id = ? AND book_id = ?",
                [id, bookID])
        }
    }

    // MARK: Settings

    func setting(_ key: String) throws -> String? {
        try database.query("SELECT value FROM app_settings WHERE key = ?", [key]) { $0.text(0) }
            .first
    }

    func saveSetting(_ key: String, _ value: String) throws {
        try database.run(
            """
            INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """, [key, value, Self.timestamp()])
    }

    /// Choosing a default layout applies it to every book, as on the desktop.
    func clearPageLayouts() throws {
        try database.run("UPDATE book_reading_states SET page_layout = '' WHERE page_layout <> ''")
    }
}
