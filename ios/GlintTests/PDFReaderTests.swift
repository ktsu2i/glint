import PDFKit
import Testing
import UIKit

@testable import Glint

@MainActor
struct PDFReaderTests {
    let model: PDFReaderModel
    let window: UIWindow

    init() async throws {
        let service = try makeService()
        let book = try service.add(Fixtures.url("generated-reader.pdf"))
        let preferences = Preferences(store: service.store)
        let library = LibraryModel(service: service, preferences: preferences)
        model = PDFReaderModel(book: book, target: nil, library: library, preferences: preferences)
        let scene = try #require(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        window = UIWindow(windowScene: scene)
        window.addSubview(model.view)
        window.isHidden = false
        try await show(CGSize(width: 400, height: 660))
    }

    private func show(_ size: CGSize) async throws {
        model.view.frame = CGRect(origin: .zero, size: size)
        model.resize(size)
        try await Task.sleep(for: .milliseconds(300))
    }

    private var savedPage: Int { get throws { try model.store.book(model.book.id).lastPage } }

    @Test func turnsSinglePages() async throws {
        #expect(!model.isSpread)
        #expect(await model.turnPage(forward: true))
        #expect(model.page == 2)
        #expect(try savedPage == 2)
        #expect(await model.turnPage(forward: true))
        #expect(await model.turnPage(forward: true) == false)
        #expect(await model.turnPage(forward: false))
        #expect(model.page == 2)
    }

    @Test func turnsSpreadsAndKeepsThePageWhenFolded() async throws {
        try await show(CGSize(width: 860, height: 660))
        #expect(model.isSpread)
        #expect(await model.turnPage(forward: true))
        #expect(model.page == 3)
        #expect(await model.turnPage(forward: true) == false)
        try await show(CGSize(width: 400, height: 660))
        #expect(model.page == 3)
        try await show(CGSize(width: 860, height: 660))
        #expect(model.page == 3)
        #expect(await model.turnPage(forward: false))
        #expect(model.page == 1)
    }

    @Test func doubleTapZoomsOnlyInTheMiddle() throws {
        #expect(!model.zooms(at: CGPoint(x: 390, y: 300)))
        #expect(model.zooms(at: CGPoint(x: 200, y: 300)))
        let page = try #require(model.view.document?.page(at: 0))
        let spot = model.view.convert(CGPoint(x: 200, y: 300), to: page)
        model.handleDoubleTap(at: CGPoint(x: 200, y: 300))
        #expect(model.isZoomed)
        // What was tapped is now in the middle.
        let shown = model.view.convert(spot, from: page)
        #expect(abs(shown.x - 200) < 20 && abs(shown.y - 330) < 20)
        model.handleDoubleTap(at: CGPoint(x: 200, y: 300))
        #expect(!model.isZoomed)
    }

    @Test func opensAtTheSavedPage() async throws {
        #expect(await model.turnPage(forward: true))
        let again = PDFReaderModel(
            book: try model.store.book(model.book.id), target: nil, library: model.library,
            preferences: model.preferences)
        #expect(again.page == 2)
        window.addSubview(again.view)
        again.view.frame = CGRect(x: 0, y: 0, width: 400, height: 660)
        again.resize(CGSize(width: 400, height: 660))
        try await Task.sleep(for: .milliseconds(300))
        #expect(again.page == 2)
        #expect(again.view.currentPage?.label == "2")
        #expect(try savedPage == 2)
    }

    @Test func unfoldingKeepsTheRightPage() async throws {
        #expect(await model.turnPage(forward: true))
        try await show(CGSize(width: 860, height: 660))
        #expect(model.page == 2)
        try await show(CGSize(width: 400, height: 660))
        #expect(model.page == 2)
    }

    @Test func turningAPageFitsItAgain() async throws {
        try await show(CGSize(width: 590, height: 300))
        model.zoom(by: 2)
        #expect(model.isZoomed)
        #expect(await model.turnPage(forward: true))
        #expect(!model.isZoomed)
        model.fitWidth()
        #expect(abs(model.view.scaleFactor * 612 - 590) < 1)
        #expect(model.isZoomed)
    }

    @Test func jumpsCanBeUndone() {
        model.jump { model.show(progress: 1) }
        #expect(model.page == 3 || model.view.currentPage?.label == "3")
        model.goBack()
        #expect(model.back.isEmpty)
        #expect(model.forward == [.page(3)] || model.forward == [.page(1)])
    }

    @Test func bookmarksThePage() {
        model.toggleBookmark()
        #expect(model.pageBookmarks.map(\.page) == [1])
        model.toggleBookmark()
        #expect(model.bookmarks.isEmpty)
    }

    @Test func highlightsASelection() async throws {
        let page = try #require(model.view.document?.page(at: 0))
        model.view.setCurrentSelection(
            page.selection(for: NSRange(location: 0, length: 9)), animate: false)
        try await Task.sleep(for: .milliseconds(200))
        #expect(model.selection?.text == "Section 1")
        model.highlightSelection(.pink)
        let saved = try #require(model.highlights.first)
        #expect(try model.store.highlights(of: model.book.id) == [saved])
        // The title is near the top left of the page.
        #expect(saved.rects.allSatisfy { $0.x < 0.3 && $0.y < 0.2 })
        #expect(page.annotations.contains { $0.type == "Highlight" })
        // A tap on it, or just below it, opens it.
        let frame = model.view.convert(
            PDFGeometry(page).pageRect(try #require(saved.rects.first)), from: page)
        model.handleTap(at: CGPoint(x: frame.midX, y: frame.maxY + 8))
        #expect(model.activeHighlightID == saved.id)
        model.removeHighlight(saved.id)
        #expect(!page.annotations.contains { $0.type == "Highlight" })
    }
}
