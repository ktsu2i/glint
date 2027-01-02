import SwiftUI

/// Somewhere in a book: a page of a PDF or a CFI in an EPUB.
nonisolated enum Place: Equatable, Sendable {
    case page(Int)
    case cfi(String, progress: Double)
}

/// Selected text that can become a highlight. A PDF selection has a part for each page.
nonisolated struct PendingSelection: Equatable, Sendable {
    struct Part: Equatable, Sendable {
        var page: Int
        var text: String
        var rects: [HighlightRect] = []
        var cfi = ""
    }
    var parts: [Part]
    var text: String { parts.map(\.text).joined(separator: " ") }
}

nonisolated struct Footnote: Identifiable, Equatable, Sendable {
    let id = UUID()
    let paragraphs: [String]
    let href: String
}

/// What the bars, panels, and menus of the reader show and do. The PDF and EPUB readers
/// subclass it with how their pages move and draw.
@Observable
class ReaderModel {
    let book: Book
    let library: LibraryModel
    let preferences: Preferences
    let speech = SpeechReader()

    var isReady = false
    var failure: String?
    var contents: [ContentsLine] = []
    /// From 0 to 1 through the whole book, for the slider.
    var progress = 0.0
    var chapter = ""
    var pageBookmarks: [Bookmark] = []
    var selection: PendingSelection?
    var activeHighlightID: Int64?
    var footnote: Footnote?
    var showsBars: Bool
    private(set) var highlights: [Highlight] = []
    private(set) var bookmarks: [Bookmark] = []
    private(set) var back: [Place] = []
    private(set) var forward: [Place] = []
    private(set) var ownLayout: PageLayout?
    private(set) var size = CGSize.zero

    var store: LibraryStore { library.store }
    var text: Localizer { preferences.text }
    var layout: PageLayout { ownLayout ?? preferences.layout }
    /// Two pages need a screen that is wider than high, such as an open iPhone Duo.
    var isSpread: Bool { layout == .spread && size.width > size.height && size.width >= 600 }
    var activeHighlight: Highlight? { highlights.first { $0.id == activeHighlightID } }

    // What each format provides.
    var isRightToLeft: Bool { false }
    var place: Place? { nil }
    var positionLabel: String { "" }
    /// The text on screen, for read aloud.
    func visibleText() async -> String { "" }
    /// Turns the page and tells whether there was one to turn to.
    func turnPage(forward: Bool) async -> Bool { false }
    func show(_ place: Place) {}
    func show(_ line: ContentsLine) {}
    func show(progress: Double) {}
    func show(_ match: SegmentMatch, query: String) {}
    func label(at progress: Double) async -> String { "" }
    func label(of place: Place) -> String { "" }
    func clearSelection() { selection = nil }
    func highlightsChanged() {}
    func bookmarksChanged() {}
    func displayChanged() {}
    func pageForBookmark() -> Bookmark? { nil }

    init(book: Book, library: LibraryModel, preferences: Preferences) {
        self.book = book
        self.library = library
        self.preferences = preferences
        ownLayout = book.pageLayout
        showsBars = preferences.showsBarsOnOpen
        library.attempt("error.loadHighlights") {
            highlights = try store.highlights(of: book.id)
        }
        library.attempt("error.loadBookmarks") {
            bookmarks = try store.bookmarks(of: book.id)
        }
    }

    func resize(_ size: CGSize) {
        guard size != self.size, size.width > 0 else { return }
        self.size = size
        displayChanged()
    }

    func setLayout(_ layout: PageLayout) {
        ownLayout = layout
        library.attempt("error.saveReading") { try store.savePageLayout(book.id, layout) }
        displayChanged()
    }

    func close() {
        speech.stop()
        library.closeBook()
    }

    // MARK: Moving

    /// Handles a tap by where it is across the page: the sides turn it, the middle
    /// shows or hides the bars.
    /// The share of the width at each side where a tap turns the page.
    static let turnZone = 0.25

    func tap(at x: Double) {
        if activeHighlightID != nil || selection != nil {
            activeHighlightID = nil
            clearSelection()
        } else if x < Self.turnZone {
            turn(left: true)
        } else if x > 1 - Self.turnZone {
            turn(left: false)
        } else {
            withAnimation(.easeOut(duration: 0.2)) { showsBars.toggle() }
        }
    }

    func turn(left: Bool) {
        let isForward = left == isRightToLeft
        Task { _ = await turnPage(forward: isForward) }
    }

    /// Remembers the current place, so the reader can return from a jump.
    func recordJump() {
        guard let place, back.last != place else { return }
        back.append(place)
        forward = []
    }

    func jump(_ move: () -> Void) {
        recordJump()
        move()
    }

    func goBack() {
        guard let target = back.popLast() else { return }
        if let place { forward.append(place) }
        show(target)
    }

    func goForward() {
        guard let target = forward.popLast() else { return }
        if let place { back.append(place) }
        show(target)
    }

    func savePosition(page: Int, pageCount: Int, cfi: String = "") {
        library.attempt("error.savePosition") {
            try store.savePosition(book.id, page: page, pageCount: pageCount, cfi: cfi)
        }
    }

    // MARK: Highlights

    func setHighlights(_ highlights: [Highlight]) { self.highlights = highlights }

    func highlightSelection(_ color: HighlightColor) {
        guard let selection else { return }
        library.attempt("error.saveHighlight") {
            for part in selection.parts {
                highlights.append(
                    try store.addHighlight(
                        to: book.id, page: part.page, color: color, text: part.text,
                        rects: part.rects, cfi: part.cfi))
            }
        }
        highlights.sort { ($0.page, $0.id) < ($1.page, $1.id) }
        clearSelection()
        highlightsChanged()
    }

    private func change(_ id: Int64, _ save: () throws -> Void, _ apply: (inout Highlight) -> Void) {
        guard let index = highlights.firstIndex(where: { $0.id == id }),
            library.attempt("error.saveHighlight", save)
        else { return }
        apply(&highlights[index])
        highlightsChanged()
    }

    func recolor(_ id: Int64, _ color: HighlightColor) {
        change(id) { try store.setHighlightColor(id, color) } _: { $0.color = color }
    }

    func setNote(_ id: Int64, _ note: String) {
        let note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        change(id) { try store.setHighlightNote(id, note) } _: { $0.note = note }
    }

    func removeHighlight(_ id: Int64) {
        guard library.attempt("error.saveHighlight", { try store.removeHighlight(id) }) else {
            return
        }
        highlights.removeAll { $0.id == id }
        if activeHighlightID == id { activeHighlightID = nil }
        highlightsChanged()
    }

    func show(_ highlight: Highlight) {
        show(highlight.cfi.isEmpty ? .page(highlight.page) : .cfi(highlight.cfi, progress: 0))
    }

    // MARK: Bookmarks

    func setBookmarks(_ bookmarks: [Bookmark]) { self.bookmarks = bookmarks }

    func toggleBookmark() {
        if !pageBookmarks.isEmpty {
            pageBookmarks.forEach(removeBookmark)
        } else if let bookmark = pageForBookmark(),
            library.attempt("error.saveBookmark", { try store.addBookmark(bookmark, to: book.id) })
        {
            bookmarks.append(bookmark)
            bookmarks.sort { ($0.page, $0.progress) < ($1.page, $1.progress) }
            bookmarksChanged()
        }
    }

    func removeBookmark(_ bookmark: Bookmark) {
        guard
            library.attempt(
                "error.saveBookmark", { try store.removeBookmark(bookmark, from: book.id) })
        else { return }
        bookmarks.removeAll { $0.id == bookmark.id }
        bookmarksChanged()
    }

    func show(_ bookmark: Bookmark) {
        show(
            bookmark.cfi.isEmpty
                ? .page(bookmark.page) : .cfi(bookmark.cfi, progress: bookmark.progress))
    }

    // MARK: Read aloud

    func toggleSpeech() {
        if speech.isActive { speech.stop() } else { Task { await readAloud() } }
    }

    /// Reads the page on screen, then turns it and goes on.
    private func readAloud() async {
        speech.start()
        while speech.isActive {
            let text = await visibleText()
            if !text.isEmpty {
                let isFinished = await speech.speak(text, preferences)
                guard isFinished else { break }
            }
            guard speech.isActive, await turnPage(forward: true) else { break }
        }
        speech.stop()
    }
}
