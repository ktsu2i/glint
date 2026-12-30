import Foundation
import Testing

@testable import Glint

/// A service on a temporary directory, with the migrations the app ships.
func makeService() throws -> BookService {
    let migrations = try #require(
        Bundle.main.url(forResource: "migrations", withExtension: nil))
    return try BookService(
        directory: .temporaryDirectory.appending(path: UUID().uuidString), migrations: migrations)
}

final class Fixtures {
    static func url(_ name: String) throws -> URL {
        try #require(
            Bundle(for: Fixtures.self).url(
                forResource: name, withExtension: nil, subdirectory: "testdata"))
    }
}

struct LibraryStoreTests {
    let service: BookService
    let book: Book
    var store: LibraryStore { service.store }

    init() throws {
        service = try makeService()
        book = try service.add(Fixtures.url("generated-reader.pdf"))
    }

    @Test func reopeningAppliesNoMigrationTwice() throws {
        let migrations = try #require(
            Bundle.main.url(forResource: "migrations", withExtension: nil))
        let again = try BookService(directory: service.directory, migrations: migrations)
        #expect(try again.store.allBooks().map(\.id) == [book.id])
    }

    @Test func positionKeepsLayoutAndBinding() throws {
        try store.savePageLayout(book.id, .spread)
        try store.saveBinding(book.id, .rightToLeft)
        try store.savePosition(book.id, page: 3, pageCount: 4, cfi: "")
        let saved = try store.book(book.id)
        #expect(saved.lastPage == 3)
        #expect(saved.pageCount == 4)
        #expect(saved.pageLayout == .spread)
        #expect(saved.binding == .rightToLeft)
        #expect(saved.progress == 0.75)
        #expect(throws: LibraryError.invalidPosition) {
            try store.savePosition(book.id, page: 5, pageCount: 4, cfi: "")
        }
        try store.clearPageLayouts()
        #expect(try store.book(book.id).pageLayout == nil)
    }

    @Test func highlightsRoundTrip() throws {
        let rect = HighlightRect(x: 0.1, y: 0.2, width: 0.3, height: 0.05)
        let added = try store.addHighlight(
            to: book.id, page: 2, color: .green, text: " text ", rects: [rect])
        try store.setHighlightColor(added.id, .pink)
        try store.setHighlightNote(added.id, " note ")
        let saved = try #require(try store.highlights(of: book.id).first)
        #expect(saved.text == "text")
        #expect(saved.color == .pink)
        #expect(saved.note == "note")
        #expect(saved.rects == [rect])
        try store.removeHighlight(added.id)
        #expect(try store.highlights(of: book.id).isEmpty)
    }

    @Test func highlightNeedsExactlyOnePlace() {
        let rect = HighlightRect(x: 0, y: 0, width: 1, height: 1)
        #expect(throws: LibraryError.invalidHighlight) {
            try store.addHighlight(to: book.id, page: 1, color: .yellow, text: "a")
        }
        #expect(throws: LibraryError.invalidHighlight) {
            try store.addHighlight(
                to: book.id, page: 1, color: .yellow, text: "a", rects: [rect], cfi: "epubcfi(/6/2)")
        }
    }

    @Test func bookmarksAreKeptOnce() throws {
        let bookmark = Bookmark(page: 2, cfi: "epubcfi(/6/4!/4/2)", progress: 0.4)
        try store.addBookmark(bookmark, to: book.id)
        try store.addBookmark(bookmark, to: book.id)
        #expect(try store.bookmarks(of: book.id) == [bookmark])
        try store.removeBookmark(bookmark, from: book.id)
        #expect(try store.bookmarks(of: book.id).isEmpty)
    }

    @Test func collections() throws {
        let id = try store.createCollection(" Swift ")
        try store.setMembership(of: book.id, in: id, true)
        #expect(
            try store.collections() == [BookCollection(id: id, name: "Swift", bookIDs: [book.id])])
        #expect(throws: LibraryError.collectionNameTaken) { try store.createCollection("swift") }
        #expect(throws: LibraryError.invalidCollectionName) { try store.createCollection("  ") }
        try store.renameCollection(id, to: "SWIFT")
        try service.remove(book)
        #expect(try store.collections().first?.bookIDs == [])
    }

    private func save(_ texts: [String]) throws {
        try store.saveSegments(
            texts.enumerated().map {
                BookSegment(
                    ordinal: $0 + 1, kind: "page", location: "page:\($0 + 1)", heading: "", text: $1)
            }, of: book.id, total: texts.count)
    }

    @Test func searchRanksPhrasesAndFindsShortTerms() throws {
        try save(["memory and safety", "Memory Safety matters", "本を読む", "100% _done_"])
        #expect(try store.search("memory safety", in: book.id).map(\.page) == [2, 1])
        #expect(try store.search("本", in: book.id).map(\.page) == [3])
        #expect(try store.search("ＭＥＭＯＲＹ", in: book.id).count == 2)
        #expect(try store.search("0%", in: book.id).map(\.page) == [4])
        #expect(try store.search("%", in: book.id).map(\.page) == [4])
        #expect(try store.search("\"quoted\" OR", in: book.id).isEmpty)
        #expect(throws: LibraryError.invalidQuery) { try store.search("  ", in: book.id) }
        let hit = try #require(try store.searchLibrary("memory").first)
        #expect(hit.bookID == book.id)
        #expect(hit.total == 2)
    }

    @Test func excerptShowsTheMatch() throws {
        try save([String(repeating: "x ", count: 300) + "needle" + String(repeating: " y", count: 300)])
        let excerpt = try #require(try store.search("needle", in: book.id).first?.excerpt)
        #expect(excerpt.contains("needle"))
        #expect(excerpt.hasPrefix("…") && excerpt.hasSuffix("…"))
    }
}
