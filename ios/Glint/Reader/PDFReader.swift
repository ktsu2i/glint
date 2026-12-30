import PDFKit
import SwiftUI

final class PDFReaderModel: ReaderModel {
    @ObservationIgnored let view = PageFittingPDFView()
    private(set) var page = 1
    private(set) var pageCount = 0
    private(set) var binding: BindingSide
    var isLocked = false
    private var document: PDFDocument?
    @ObservationIgnored private var drawn: [PDFAnnotation] = []
    @ObservationIgnored private var tasks: [Task<Void, Never>] = []
    @ObservationIgnored private var target: (page: Int, query: String)?

    init(
        book: Book, target: (page: Int, query: String)?, library: LibraryModel,
        preferences: Preferences
    ) {
        binding = book.binding
        super.init(book: book, library: library, preferences: preferences)
        self.target = target
        page = target?.page ?? book.lastPage
        view.backgroundColor = .clear
        view.displaysPageBreaks = true
        view.pageBreakMargins = UIEdgeInsets(top: 4, left: 0, bottom: 4, right: 0)
        view.displayDirection = .horizontal
        view.isAccessibilityElement = false
        view.accessibilityIdentifier = "pdf-page"
        view.onResize = { [weak self] in self?.displayChanged() }
        guard let document = PDFDocument(url: library.service.file(of: book)) else {
            failure = text("error.openPdf")
            return
        }
        self.document = document
        if document.isLocked { isLocked = true } else { open(document) }
    }

    func unlock(_ password: String) -> Bool {
        guard let document, document.unlock(withPassword: password) else { return false }
        isLocked = false
        open(document)
        return true
    }

    private func open(_ document: PDFDocument) {
        pageCount = document.pageCount
        page = min(max(1, page), max(1, pageCount))
        contents = document.contentsLines()
        view.document = document
        follow(.PDFViewPageChanged) { $0.pageChanged() }
        follow(.PDFViewSelectionChanged) { $0.selectionChanged() }
        drawHighlights()
        isReady = true
        displayChanged()
        if let target, !target.query.isEmpty { find(target.query, on: target.page) }
    }

    private func follow(_ name: Notification.Name, _ handle: @escaping (PDFReaderModel) -> Void) {
        let view = view
        tasks.append(
            Task { [weak self] in
                for await _ in NotificationCenter.default.notifications(named: name, object: view)
                    .map({ _ in () })
                {
                    guard let self else { return }
                    handle(self)
                }
            })
    }

    override func close() {
        tasks.forEach { $0.cancel() }
        super.close()
    }

    // MARK: Moving

    override var isRightToLeft: Bool { binding == .rightToLeft }
    override var place: Place? { isReady ? .page(page) : nil }
    override var positionLabel: String {
        text("library.pageProgress", ["current": page, "total": pageCount])
    }

    /// Follows PDFView to another page. Until it has laid out its pages it reports the first
    /// one, which is not where the reader is.
    private func pageChanged() {
        guard isReady, view.isSettled, let current = view.currentPage, let document else { return }
        let number = document.index(for: current) + 1
        // PDFView names the first page of a spread; keep the second when the reader is on it,
        // so that folding the device returns to it.
        if number != page, isSpread, visiblePages.contains(number) { return }
        moved(to: number)
    }

    private func moved(to number: Int) {
        page = number
        progress = pageCount > 1 ? Double(page - 1) / Double(pageCount - 1) : 1
        chapter = contents.last { $0.page <= page }?.title ?? ""
        updatePageBookmarks()
        // The last spread counts as the end of the book.
        let isLastSpread = isSpread && page + 1 == pageCount
        savePosition(page: isLastSpread ? pageCount : page, pageCount: pageCount)
    }

    private var visiblePages: [Int] {
        guard isSpread else { return [page] }
        let first = page - (page - 1) % 2
        return [first, first + 1].filter { $0 <= pageCount }
    }

    override func displayChanged() {
        guard document != nil, size.width > 0 else { return }
        let current = page
        view.displayMode = isSpread ? .twoUp : .singlePage
        view.displaysRTL = isRightToLeft
        view.autoScales = true
        go(toPage: current)
        fitPage()
        moved(to: current)
    }

    private func go(toPage number: Int) {
        if let target = document?.page(at: min(max(1, number), pageCount) - 1) { view.go(to: target) }
    }

    override func show(_ place: Place) {
        if case .page(let number) = place { go(toPage: number) }
    }
    override func show(_ line: ContentsLine) { go(toPage: line.page) }
    override func show(progress: Double) { go(toPage: page(at: progress)) }
    override func show(_ match: SegmentMatch, query: String) {
        go(toPage: match.page)
        find(query, on: match.page)
    }

    private func page(at progress: Double) -> Int {
        Int((progress * Double(pageCount - 1)).rounded()) + 1
    }

    override func label(at progress: Double) async -> String {
        label(of: .page(page(at: progress)))
    }
    override func label(of place: Place) -> String {
        guard case .page(let number) = place else { return "" }
        return text("app.pageLabel", ["page": number])
    }

    override func turnPage(forward: Bool) async -> Bool {
        let pages = visiblePages
        let target = forward ? pages[pages.count - 1] + 1 : pages[0] - (isSpread ? 2 : 1)
        guard (1...pageCount).contains(target) else { return false }
        slide(fromRight: forward != isRightToLeft)
        go(toPage: target)
        fitPage()
        moved(to: target)
        return true
    }

    private func slide(fromRight: Bool) {
        guard !UIAccessibility.isReduceMotionEnabled else { return }
        let transition = CATransition()
        transition.type = .push
        transition.subtype = fromRight ? .fromRight : .fromLeft
        transition.duration = 0.28
        transition.timingFunction = CAMediaTimingFunction(name: .easeOut)
        view.layer.add(transition, forKey: "turn")
    }

    /// Whether the page is larger than the screen, so drags should scroll it.
    var isZoomed: Bool { view.scaleFactor > view.scaleFactorForSizeToFit * 1.02 }

    /// Outlines the first match of a search on a page.
    private func find(_ query: String, on number: Int) {
        guard let target = document?.page(at: number - 1), let words = target.string else { return }
        let options: NSString.CompareOptions = [.caseInsensitive, .widthInsensitive]
        let candidates = [query] + query.split(separator: " ").map(String.init)
        for candidate in candidates {
            let range = (words as NSString).range(of: candidate, options: options)
            if range.location != NSNotFound, let found = target.selection(for: range) {
                found.color = .systemYellow.withAlphaComponent(0.5)
                view.highlightedSelections = [found]
                return
            }
        }
    }

    // MARK: Display

    func setBinding(_ binding: BindingSide) {
        self.binding = binding
        library.attempt("error.saveReading") { try store.saveBinding(book.id, binding) }
        displayChanged()
    }

    func fitPage() {
        let scale = view.scaleFactorForSizeToFit
        guard scale > 0 else { return }
        view.minScaleFactor = scale * 0.8
        view.maxScaleFactor = max(scale * 6, 3)
        view.scaleFactor = scale
    }

    func fitWidth() {
        guard let current = view.currentPage else { return }
        let bounds = current.bounds(for: view.displayBox)
        let isTurned = current.rotation % 180 != 0
        let width = (isTurned ? bounds.height : bounds.width) * (isSpread ? 2 : 1)
        view.autoScales = false
        view.scaleFactor = view.bounds.width / width
        scroll(to: CGPoint(x: bounds.minX, y: bounds.maxY), on: current)
    }

    /// Scrolls a point of a page to the top left of the view, as far as the page allows.
    /// PDFView's own ways to go somewhere also undo the zoom.
    private func scroll(to point: CGPoint, on page: PDFPage) {
        guard let scroller = view.scroller else { return }
        view.layoutIfNeeded()
        let shown = view.convert(point, from: page)
        let room = CGSize(
            width: scroller.contentSize.width - scroller.bounds.width,
            height: scroller.contentSize.height - scroller.bounds.height)
        scroller.contentOffset = CGPoint(
            x: min(max(0, scroller.contentOffset.x + shown.x), max(0, room.width)),
            y: min(max(0, scroller.contentOffset.y + shown.y), max(0, room.height)))
    }

    func zoom(by factor: Double) {
        view.autoScales = false
        view.scaleFactor = min(
            view.maxScaleFactor, max(view.minScaleFactor, view.scaleFactor * factor))
    }

    // MARK: Bookmarks and speech

    override func pageForBookmark() -> Bookmark? { Bookmark(page: page, cfi: "", progress: 0) }
    override func bookmarksChanged() { updatePageBookmarks() }

    private func updatePageBookmarks() {
        let visible = visiblePages
        pageBookmarks = bookmarks.filter { visible.contains($0.page) }
    }

    override func visibleText() async -> String {
        visiblePages.compactMap { document?.page(at: $0 - 1)?.string }
            .map(PDFGeometry.joinLines).joined(separator: "\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: Highlights

    override func highlightsChanged() { drawHighlights() }

    /// Highlights are drawn as annotations in memory; the file itself never changes.
    private func drawHighlights() {
        for annotation in drawn { annotation.page?.removeAnnotation(annotation) }
        drawn = []
        for highlight in highlights {
            guard let target = document?.page(at: highlight.page - 1) else { continue }
            for rect in highlight.rects {
                let annotation = PDFAnnotation(
                    bounds: PDFGeometry(target).pageRect(rect), forType: .highlight,
                    withProperties: nil)
                annotation.color = UIColor(highlight.color.fill).withAlphaComponent(0.45)
                target.addAnnotation(annotation)
                drawn.append(annotation)
            }
        }
    }

    private func selectionChanged() {
        guard let document, let selected = view.currentSelection else {
            selection = nil
            return
        }
        let parts = selected.pages.compactMap { target -> PendingSelection.Part? in
            let geometry = PDFGeometry(target)
            let lines = selected.selectionsByLine().filter { $0.pages.contains(target) }
            let rects = lines.compactMap { geometry.highlightRect($0.bounds(for: target)) }
            let words = PDFGeometry.joinLines(lines.compactMap(\.string).joined(separator: "\n"))
            guard !rects.isEmpty, !words.isEmpty else { return nil }
            return .init(
                page: document.index(for: target) + 1, text: words,
                rects: PDFGeometry.mergeLines(rects))
        }
        selection = parts.isEmpty ? nil : PendingSelection(parts: parts)
        if selection != nil { activeHighlightID = nil }
    }

    override func clearSelection() {
        view.clearSelection()
        super.clearSelection()
    }

    func handleTap(at point: CGPoint) {
        if let target = view.page(for: point, nearest: false), let document {
            let inPage = view.convert(point, to: target)
            if let link = target.annotation(at: inPage), link.type == "Link" {
                // PDFView follows the link itself; only remember where it was.
                if link.url == nil { recordJump() }
                return
            }
            let number = document.index(for: target) + 1
            let geometry = PDFGeometry(target)
            let hit = highlights.last { highlight in
                highlight.page == number
                    && highlight.rects.contains {
                        // A line of text is thinner than a fingertip.
                        view.convert(geometry.pageRect($0), from: target)
                            .insetBy(dx: -8, dy: -12).contains(point)
                    }
            }
            if let hit, selection == nil {
                activeHighlightID = hit.id
                return
            }
        }
        view.highlightedSelections = nil
        tap(at: point.x / max(1, view.bounds.width))
    }
}

extension PDFReaderModel {
    /// Whether a double tap here zooms: only in the middle, between the sides that turn pages.
    func zooms(at point: CGPoint) -> Bool {
        let x = point.x / max(1, view.bounds.width)
        return (Self.turnZone...(1 - Self.turnZone)).contains(x)
    }

    /// Zooms in around a point in the middle of the view, or back out to the whole page.
    func handleDoubleTap(at point: CGPoint) {
        if isZoomed {
            fitPage()
            return
        }
        guard let target = view.page(for: point, nearest: true) else { return }
        let spot = view.convert(point, to: target)
        zoom(by: 2)
        scroll(
            to: CGPoint(
                x: spot.x - view.bounds.width / view.scaleFactor / 2,
                y: spot.y + view.bounds.height / view.scaleFactor / 2), on: target)
    }
}

/// Tells when its size changed, once it has laid out its pages for the new one.
final class PageFittingPDFView: PDFView {
    var onResize: () -> Void = {}
    /// Whether the pages are laid out for the current size.
    private(set) var isSettled = false
    var scroller: UIScrollView? { subviews.lazy.compactMap { $0 as? UIScrollView }.first }
    private var laidOut = CGSize.zero

    override func layoutSubviews() {
        super.layoutSubviews()
        guard bounds.size != laidOut else { return }
        laidOut = bounds.size
        isSettled = false
        // Changing the scale lays the view out again, so wait for this pass to end.
        Task {
            onResize()
            isSettled = true
        }
    }
}

/// Converts between PDF page space and the fractions highlights are saved in, which count
/// from the top left of the page as it is shown.
nonisolated struct PDFGeometry {
    private let toUnit: CGAffineTransform

    init(_ page: PDFPage) { self.init(box: page.bounds(for: .cropBox), rotation: page.rotation) }

    init(box: CGRect, rotation: Int) {
        let unit = CGAffineTransform(translationX: -box.minX, y: -box.minY)
            .concatenating(CGAffineTransform(scaleX: 1 / box.width, y: 1 / box.height))
        // From a unit page counted from the bottom left to one counted from the top left,
        // turned clockwise by the page's rotation.
        let turn =
            switch ((rotation % 360) + 360) % 360 {
            case 90: CGAffineTransform(a: 0, b: 1, c: 1, d: 0, tx: 0, ty: 0)
            case 180: CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: 1, ty: 0)
            case 270: CGAffineTransform(a: 0, b: -1, c: -1, d: 0, tx: 1, ty: 1)
            default: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: 1)
            }
        toUnit = unit.concatenating(turn)
    }

    func unitPoint(_ point: CGPoint) -> CGPoint { point.applying(toUnit) }

    func highlightRect(_ rect: CGRect) -> HighlightRect? {
        let shown = rect.applying(toUnit).intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        guard !shown.isNull, shown.width >= 0.001, shown.height >= 0.001 else { return nil }
        return HighlightRect(
            x: shown.minX, y: shown.minY, width: shown.width, height: shown.height)
    }

    func pageRect(_ rect: HighlightRect) -> CGRect {
        CGRect(x: rect.x, y: rect.y, width: rect.width, height: rect.height)
            .applying(toUnit.inverted())
    }

    /// Joins the parts of one line, as mergeLineRects does on the desktop.
    static func mergeLines(_ rects: [HighlightRect]) -> [HighlightRect] {
        var merged: [CGRect] = []
        for rect in rects.sorted(by: { ($0.y, $0.x) < ($1.y, $1.x) }) {
            let box = CGRect(x: rect.x, y: rect.y, width: rect.width, height: rect.height)
            let line = merged.firstIndex { other in
                let overlap = min(other.maxY, box.maxY) - max(other.minY, box.minY)
                let gap = max(other.minX, box.minX) - min(other.maxX, box.maxX)
                return overlap >= min(other.height, box.height) * 0.5
                    && gap <= max(other.height, box.height)
            }
            if let line { merged[line] = merged[line].union(box) } else { merged.append(box) }
        }
        return merged.map {
            HighlightRect(x: $0.minX, y: $0.minY, width: $0.width, height: $0.height)
        }
    }

    /// Turns line breaks into spaces, except between Japanese or Chinese characters.
    static func joinLines(_ text: String) -> String {
        let lines = text.split(whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        return lines.dropFirst().reduce(lines.first ?? "") { joined, line in
            let isCJK = [joined.unicodeScalars.last, line.unicodeScalars.first].allSatisfy {
                scalar in scalar.map(Self.isCJK) ?? false
            }
            return joined + (isCJK ? "" : " ") + line
        }
    }

    private static func isCJK(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.value {
        case 0x3000...0x30FF, 0x3400...0x9FFF, 0xF900...0xFAFF, 0xFF00...0xFFEF: true
        default: false
        }
    }
}

struct PDFPageView: UIViewRepresentable {
    let model: PDFReaderModel

    func makeCoordinator() -> Coordinator { Coordinator(model) }

    func makeUIView(context: Context) -> PDFView {
        let view = model.view
        let tap = UITapGestureRecognizer(
            target: context.coordinator, action: #selector(Coordinator.tapped))
        tap.delegate = context.coordinator
        view.addGestureRecognizer(tap)
        // PDFView zooms on a double tap anywhere, which gets in the way of turning pages
        // quickly, so the reader zooms only in the middle.
        for case let own as UITapGestureRecognizer in view.gestureRecognizers ?? []
        where own.numberOfTapsRequired == 2 {
            own.isEnabled = false
        }
        let zoom = UITapGestureRecognizer(
            target: context.coordinator, action: #selector(Coordinator.doubleTapped))
        zoom.numberOfTapsRequired = 2
        zoom.delegate = context.coordinator
        view.addGestureRecognizer(zoom)
        for direction in [UISwipeGestureRecognizer.Direction.left, .right] {
            let swipe = UISwipeGestureRecognizer(
                target: context.coordinator, action: #selector(Coordinator.swiped))
            swipe.direction = direction
            swipe.delegate = context.coordinator
            view.addGestureRecognizer(swipe)
        }
        return view
    }

    func updateUIView(_ view: PDFView, context: Context) {}

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        private let model: PDFReaderModel
        init(_ model: PDFReaderModel) { self.model = model }

        @objc func tapped(_ gesture: UITapGestureRecognizer) {
            model.handleTap(at: gesture.location(in: model.view))
        }

        @objc func doubleTapped(_ gesture: UITapGestureRecognizer) {
            let point = gesture.location(in: model.view)
            // The second of two quick taps arrives only here, so at the sides it turns once more.
            if model.zooms(at: point) {
                model.handleDoubleTap(at: point)
            } else {
                model.handleTap(at: point)
            }
        }

        @objc func swiped(_ gesture: UISwipeGestureRecognizer) {
            guard !model.isZoomed, model.selection == nil else { return }
            model.turn(left: gesture.direction == .right)
        }

        func gestureRecognizer(
            _ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
        ) -> Bool { true }
    }
}
