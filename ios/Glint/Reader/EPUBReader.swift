import SwiftUI
import WebKit

/// Reads an EPUB with foliate-js in a web view, as the desktop app does, so positions,
/// highlights, and bookmarks are the same CFIs in both.
final class EPUBReaderModel: ReaderModel {
    @ObservationIgnored let view: ReaderWebView
    @ObservationIgnored private let bridge = EPUBBridge()
    private(set) var isRTL = false
    private var cfi = ""
    private var startCFI = ""
    private var section = 1
    private var sectionCount = 0
    private var isDark = false
    @ObservationIgnored private var target: (page: Int, query: String)?

    init(
        book: Book, target: (page: Int, query: String)?, library: LibraryModel,
        preferences: Preferences
    ) {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(
            EPUBFiles(book: library.service.file(of: book)), forURLScheme: EPUBFiles.scheme)
        configuration.userContentController.add(bridge, name: "glint")
        configuration.websiteDataStore = .nonPersistent()
        view = ReaderWebView(frame: .zero, configuration: configuration)
        super.init(book: book, library: library, preferences: preferences)
        self.target = target
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.allowsLinkPreview = false
        #if DEBUG
            view.isInspectable = true
        #endif
        view.navigationDelegate = bridge
        bridge.model = self
        view.load(URLRequest(url: EPUBFiles.page))
    }

    override func close() {
        view.configuration.userContentController.removeAllScriptMessageHandlers()
        super.close()
    }

    func setDark(_ isDark: Bool) {
        guard isDark != self.isDark else { return }
        self.isDark = isDark
        displayChanged()
    }

    // MARK: The page

    @discardableResult
    private func run(_ script: String, _ arguments: [String: Any] = [:]) async -> Any? {
        let result = await withCheckedContinuation { continuation in
            view.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { result in
                continuation.resume(returning: ScriptResult(value: result))
            }
        }
        switch result.value {
        case .success(let value): return value
        case .failure(let error):
            print("The EPUB page failed: \(error)")
            return nil
        }
    }

    private func start(_ script: String, _ arguments: [String: Any] = [:]) {
        Task { _ = await run(script, arguments) }
    }

    private var display: [String: Any] {
        [
            "settings": [
                "epubFontScale": preferences.fontScale, "epubFont": preferences.font.rawValue,
                "epubLineHeight": preferences.lineHeight.rawValue,
                "epubMargin": preferences.margin.rawValue,
            ],
            "theme": isDark ? "dark" : "light",
            "spread": isSpread,
        ]
    }

    private var highlightValues: [[String: Any]] {
        highlights.map { ["cfi": $0.cfi, "section": $0.page, "color": $0.color.rawValue] }
    }
    private var bookmarkValues: [[String: Any]] {
        bookmarks.map { ["cfi": $0.cfi, "section": $0.page] }
    }

    fileprivate func receive(_ message: [String: Any]) {
        func string(_ key: String) -> String { message[key] as? String ?? "" }
        func number(_ key: String) -> Int { message[key] as? Int ?? 0 }
        switch string("type") {
        case "ready":
            var options = display
            options["url"] = EPUBFiles.book.absoluteString
            options["cfi"] = target == nil ? book.lastCFI : ""
            options["section"] = target?.page ?? book.lastPage
            options["highlights"] = highlightValues
            options["bookmarks"] = bookmarkValues
            start("glint.open(options)", ["options": options])
        case "opened":
            isRTL = message["rtl"] as? Bool ?? false
            let lines = message["toc"] as? [[String: Any]] ?? []
            contents = lines.enumerated().map { index, line in
                ContentsLine(
                    id: index, title: line["label"] as? String ?? "",
                    depth: line["depth"] as? Int ?? 0, href: line["href"] as? String ?? "")
            }
            sortHighlights(message["highlightOrder"])
            sortBookmarks(message["bookmarkOrder"])
        case "relocate":
            cfi = string("cfi")
            startCFI = string("startCFI")
            section = max(1, number("section"))
            sectionCount = max(section, number("sectionCount"))
            progress = min(1, max(0, message["fraction"] as? Double ?? 0))
            chapter = string("tocLabel")
            updatePageBookmarks(message["pageBookmarks"])
            isReady = true
            savePosition(page: section, pageCount: sectionCount, cfi: cfi)
            if let target, !target.query.isEmpty {
                self.target = nil
                start(
                    "await glint.goToMatch(section, query)",
                    ["section": target.page, "query": target.query])
            }
        case "selection":
            activeHighlightID = nil
            selection = PendingSelection(parts: [
                .init(page: number("section"), text: string("text"), cfi: string("cfi"))
            ])
        case "selectionCleared": selection = nil
        case "tap": tap(at: view.lastTouch.x / max(1, view.bounds.width))
        case "annotation":
            let cfi = string("cfi")
            activeHighlightID = highlights.first { $0.cfi == cfi }?.id
        case "jump": recordJump()
        case "note":
            footnote = Footnote(
                paragraphs: message["paragraphs"] as? [String] ?? [], href: string("href"))
        case "external":
            if let url = URL(string: string("url")), ["http", "https", "mailto"].contains(url.scheme) {
                UIApplication.shared.open(url)
            }
        case "failed": failure = text("error.openEpub")
        default: break
        }
    }

    fileprivate func pageStopped() { failure = text("error.openEpub") }

    // MARK: Moving

    override var isRightToLeft: Bool { isRTL }
    override var place: Place? { isReady ? .cfi(cfi, progress: progress) : nil }
    override var positionLabel: String { "\(Int((progress * 100).rounded()))%" }

    override func displayChanged() {
        guard isReady else { return }
        start("glint.setDisplay(display)", ["display": display])
    }

    override func show(_ place: Place) {
        if case .cfi(let cfi, _) = place { start("await glint.goTo(target)", ["target": cfi]) }
    }
    override func show(_ line: ContentsLine) {
        start("await glint.goTo(target)", ["target": line.href])
    }
    override func show(progress: Double) {
        start("await glint.goToFraction(target)", ["target": progress])
    }
    override func show(_ match: SegmentMatch, query: String) {
        start(
            "await glint.goToMatch(section, query)", ["section": match.page, "query": query])
    }
    func show(_ footnote: Footnote) {
        jump { start("await glint.goTo(target)", ["target": footnote.href]) }
    }

    override func label(at progress: Double) async -> String {
        let label = await run("return glint.labelAt(target)", ["target": progress]) as? String ?? ""
        let percent = "\(Int((progress * 100).rounded()))%"
        return label.isEmpty ? percent : "\(label) · \(percent)"
    }
    override func label(of place: Place) -> String {
        guard case .cfi(_, let progress) = place else { return "" }
        return "\(Int((progress * 100).rounded()))%"
    }

    override func turnPage(forward: Bool) async -> Bool {
        if forward, await run("return glint.atEnd()") as? Bool ?? true { return false }
        await run(forward ? "await glint.next()" : "await glint.previous()")
        return true
    }

    override func visibleText() async -> String {
        await run("return glint.speechText()") as? String ?? ""
    }

    // MARK: Highlights and bookmarks

    override func clearSelection() {
        super.clearSelection()
        start("glint.clearSelection()")
    }

    override func highlightsChanged() {
        Task {
            sortHighlights(
                await run("return await glint.setHighlights(next)", ["next": highlightValues]))
        }
    }

    override func bookmarksChanged() {
        Task {
            let result =
                await run("return glint.setBookmarks(next)", ["next": bookmarkValues])
                as? [String: Any]
            sortBookmarks(result?["order"])
            updatePageBookmarks(result?["page"])
        }
    }

    override func pageForBookmark() -> Bookmark? {
        startCFI.isEmpty ? nil : Bookmark(page: section, cfi: startCFI, progress: progress)
    }

    private func updatePageBookmarks(_ value: Any?) {
        let page = Set(value as? [String] ?? [])
        pageBookmarks = bookmarks.filter { page.contains($0.cfi) }
    }

    /// Only the page can compare CFIs, so it tells the reading order.
    private func sortHighlights(_ value: Any?) {
        guard let order = value as? [String] else { return }
        setHighlights(
            order.reduce(into: []) { sorted, cfi in
                sorted += highlights.filter { new in
                    new.cfi == cfi && !sorted.contains { $0.id == new.id }
                }
            })
    }

    private func sortBookmarks(_ value: Any?) {
        guard let order = value as? [String] else { return }
        setBookmarks(order.compactMap { cfi in bookmarks.first { $0.cfi == cfi } })
    }
}

/// Carries a script's result, which stays on the main actor, through a continuation.
private struct ScriptResult: @unchecked Sendable {
    let value: Result<Any, any Error>
}

/// Receives the page's messages without keeping the reader alive.
private final class EPUBBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    weak var model: EPUBReaderModel?

    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        // Book frames are blob: documents; only the app's own page may send messages.
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any] else {
            return
        }
        model?.receive(body)
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
        let url = action.request.url
        if action.targetFrame?.isMainFrame == true { return url == EPUBFiles.page ? .allow : .cancel }
        return ["blob", "about"].contains(url?.scheme) ? .allow : .cancel
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { model?.pageStopped() }
}

/// Serves the EPUB page and the open book to the web view, and nothing else.
private final class EPUBFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "glint-app"
    static let page = URL(string: "\(scheme)://reader/index.html")!
    static let book = URL(string: "\(scheme)://reader/book.epub")!
    private static let types = [
        "html": "text/html", "js": "text/javascript", "css": "text/css",
        "epub": "application/epub+zip",
    ]
    private let file: URL

    init(book: URL) { file = book }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url,
            let source = source(of: url), let data = try? Data(contentsOf: source, options: .mappedIfSafe),
            let response = HTTPURLResponse(
                url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": Self.types[url.pathExtension] ?? "application/octet-stream",
                    "Content-Length": String(data.count),
                ])
        else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

    private func source(of url: URL) -> URL? {
        if url == Self.book { return file }
        guard let root = Bundle.main.url(forResource: "web", withExtension: nil) else { return nil }
        let target = root.appending(path: url.path).standardizedFileURL
        return target.path.hasPrefix(root.standardizedFileURL.path + "/") ? target : nil
    }
}

/// Remembers where it was touched. The page cannot tell reliably: while it slides to the next
/// one, its own coordinates move under the finger.
final class ReaderWebView: WKWebView {
    private(set) var lastTouch = CGPoint.zero

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        if event?.type == .touches { lastTouch = point }
        return super.hitTest(point, with: event)
    }
}

struct EPUBPageView: UIViewRepresentable {
    let model: EPUBReaderModel
    func makeUIView(context: Context) -> WKWebView { model.view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
