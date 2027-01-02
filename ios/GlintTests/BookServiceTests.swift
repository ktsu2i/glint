import Foundation
import Testing

@testable import Glint

struct BookServiceTests {
    let service: BookService
    init() throws { service = try makeService() }

    @Test(arguments: ["generated-reader.pdf", "generated-reader.epub"])
    func importsAndPrepares(name: String) throws {
        let added = try service.add(Fixtures.url(name))
        #expect(added.name == "generated-reader")
        #expect(added.lastOpenedAt.isEmpty)
        try service.prepare(added)
        let book = try service.store.book(added.id)
        #expect(book.coverStatus == .ready)
        #expect(book.pageCount > 1)
        #expect(try service.store.segmentCount(of: book.id) == book.pageCount)
        let cover = try #require(service.cover(of: book))
        #expect(FileManager.default.fileExists(atPath: cover.path))
        // The same file again is the same book.
        #expect(try service.add(Fixtures.url(name)).id == book.id)
        try service.remove(book)
        #expect(!service.isAvailable(book))
        #expect(!FileManager.default.fileExists(atPath: cover.path))
    }

    @Test func refusesProtectedAndUnknownFiles() throws {
        #expect(throws: LibraryError.protectedBook) {
            try service.add(Fixtures.url("generated-reader-drm.epub"))
        }
        #expect(throws: LibraryError.unsupportedFormat) {
            try service.add(Fixtures.url("README.md"))
        }
        let fake = URL.temporaryDirectory.appending(path: "\(UUID()).pdf")
        try Data("not a pdf".utf8).write(to: fake)
        #expect(throws: LibraryError.damagedPDF) { try service.add(fake) }
        #expect(try service.store.allBooks().isEmpty)
    }

    @Test func relinkKeepsTheFormat() throws {
        let book = try service.add(Fixtures.url("generated-reader.pdf"))
        #expect(throws: LibraryError.formatMismatch) {
            try service.relink(book, to: Fixtures.url("generated-reader.epub"))
        }
        try FileManager.default.removeItem(at: service.file(of: book))
        try service.relink(book, to: Fixtures.url("generated-reader.pdf"))
        #expect(service.isAvailable(try service.store.book(book.id)))
    }

    @Test func missingFileComesBackWhenAddedAgain() throws {
        let book = try service.add(Fixtures.url("generated-reader.pdf"))
        try FileManager.default.removeItem(at: service.file(of: book))
        #expect(try service.add(Fixtures.url("generated-reader.pdf")).id == book.id)
        #expect(service.isAvailable(book))
    }
}

struct TextTests {
    @Test func readsMarkup() {
        let markup = """
            <html><head><style>p > a {}</style><script>if (a < b) {}</script></head><body>
            <h1>Title <em>one</em></h1><p title="a > b">A&amp;B&nbsp;&#x3042;&#12356; &unknown;</p>
            <!-- <p>hidden</p> --><p><![CDATA[x < y]]></p></body></html>
            """
        let text = HTMLText(markup)
        #expect(text.heading == "Title one")
        #expect(text.text == "Title one\nA&B\u{a0}あい &unknown;\nx < y")
    }

    @Test func resolvesPaths() {
        #expect(EPUBPackage.resolve("../a%20b.xhtml", in: "OEBPS/text") == "OEBPS/a b.xhtml")
        #expect(EPUBPackage.resolve("a.xhtml", in: "") == "a.xhtml")
    }

    @Test func damagedArchivesAreRefused() {
        #expect(ZipArchive(data: Data()) == nil)
        #expect(ZipArchive(data: Data(repeating: 0x50, count: 100)) == nil)
    }

    @Test func joinsLines() {
        #expect(PDFGeometry.joinLines("one\ntwo\n") == "one two")
        #expect(PDFGeometry.joinLines("日本\n語") == "日本語")
    }

    @Test(arguments: [0, 90, 180, 270])
    func geometryRoundTrips(rotation: Int) throws {
        let geometry = PDFGeometry(box: CGRect(x: 10, y: 20, width: 200, height: 400), rotation: rotation)
        let rect = CGRect(x: 30, y: 60, width: 50, height: 10)
        let shown = try #require(geometry.highlightRect(rect))
        let back = geometry.pageRect(shown)
        #expect(abs(back.minX - rect.minX) < 0.001 && abs(back.maxY - rect.maxY) < 0.001)
        // The start of the text is where a reader sees it.
        let corner = geometry.unitPoint(CGPoint(x: 10, y: 420))
        let expected: [Int: CGPoint] = [
            0: CGPoint(x: 0, y: 0), 90: CGPoint(x: 1, y: 0), 180: CGPoint(x: 1, y: 1),
            270: CGPoint(x: 0, y: 1),
        ]
        #expect(corner == expected[rotation])
    }

    @Test func mergesRectsOfALine() {
        let a = HighlightRect(x: 0.1, y: 0.1, width: 0.2, height: 0.02)
        let b = HighlightRect(x: 0.31, y: 0.1, width: 0.2, height: 0.02)
        let c = HighlightRect(x: 0.1, y: 0.2, width: 0.2, height: 0.02)
        #expect(PDFGeometry.mergeLines([c, b, a]).count == 2)
    }

    @Test func headingPaths() {
        let lines = [
            ContentsLine(id: 0, title: "I", depth: 0, page: 1),
            ContentsLine(id: 1, title: "A", depth: 1, page: 2),
            ContentsLine(id: 2, title: "B", depth: 1, page: 5),
        ]
        #expect(lines.headingPath(at: 6) == "I > B")
        #expect(lines.headingPath(at: 1) == "I")
        #expect([ContentsLine]().headingPath(at: 1) == "")
    }

    @MainActor @Test func bothLanguagesHaveEveryString() {
        for language in AppLanguage.allCases {
            let text = Localizer(language)
            let keys =
                Accent.allCases.map(\.nameKey) + LibrarySort.allCases.map(\.nameKey)
                + LibraryFilter.Status.allCases.map(\.nameKey)
                + LibraryFilter.Format.allCases.map(\.nameKey) + EPUBFont.allCases.map(\.nameKey)
                + Spacing.allCases.map(\.nameKey) + AppIconGroup.all.map(\.nameKey)
            for key in keys { #expect(text(key) != key, "\(key) in \(language)") }
            for icon in AppIconGroup.all.flatMap(\.icons) {
                #expect(!AppIconGroup.name(of: icon, text).contains("."))
            }
        }
    }

    @Test func speechPicksJapanese() {
        #expect(SpeechReader.hasJapanese("Swift の本"))
        #expect(!SpeechReader.hasJapanese("A Swift book"))
    }
}
