import Foundation

nonisolated enum BookFormat: String, Sendable {
    case pdf, epub
}

nonisolated enum PageLayout: String, CaseIterable, Sendable {
    case single, spread
}

nonisolated enum BindingSide: String, Sendable {
    case leftToRight = "ltr"
    case rightToLeft = "rtl"
}

nonisolated enum CoverStatus: String, Sendable {
    case pending, ready, failed
}

nonisolated struct Book: Identifiable, Hashable, Sendable {
    let id: String
    var title: String
    var displayName: String
    /// Relative to the data directory, which moves when iOS updates the app.
    var sourcePath: String
    var fileHash: String
    var format: BookFormat
    var pageCount: Int
    var coverPath: String
    var coverStatus: CoverStatus
    var importedAt: String
    var lastOpenedAt: String
    var lastPage: Int
    var lastCFI: String
    var binding: BindingSide
    /// Nil when the book follows the default layout.
    var pageLayout: PageLayout?

    var name: String { displayName.isEmpty ? title : displayName }

    /// From 0 to 1, by page for PDFs and by section for EPUBs, as on the desktop.
    var progress: Double {
        pageCount < 1 ? 0 : min(1, max(0, Double(lastPage) / Double(pageCount)))
    }
}

nonisolated enum HighlightColor: String, CaseIterable, Identifiable, Sendable {
    case yellow, green, pink, purple
    var id: String { rawValue }
}

/// A rectangle in fractions of the page size, from the top left.
nonisolated struct HighlightRect: Codable, Hashable, Sendable {
    var x: Double
    var y: Double
    var width: Double
    var height: Double
}

nonisolated struct Highlight: Identifiable, Hashable, Sendable {
    let id: Int64
    /// The page of a PDF or the section of an EPUB.
    var page: Int
    var color: HighlightColor
    var text: String
    var note: String
    var rects: [HighlightRect]
    var cfi: String
}

nonisolated struct Bookmark: Identifiable, Hashable, Sendable {
    var page: Int
    var cfi: String
    var progress: Double
    var id: String { "\(page)|\(cfi)" }
}

nonisolated struct BookCollection: Identifiable, Hashable, Sendable {
    let id: Int64
    var name: String
    var bookIDs: [String]
}

nonisolated struct BookSegment: Sendable {
    var ordinal: Int
    var kind: String
    var location: String
    var heading: String
    var text: String
}

nonisolated struct SegmentMatch: Identifiable, Hashable, Sendable {
    var page: Int
    var heading: String
    var excerpt: String
    var count: Int
    var id: Int { page }
}

nonisolated struct LibraryMatch: Identifiable, Hashable, Sendable {
    var bookID: String
    var total: Int
    var segments: [SegmentMatch]
    var id: String { bookID }
}

nonisolated enum LibraryError: Error {
    case bookNotFound
    case invalidPosition
    case invalidHighlight
    case invalidNote
    case invalidBookmark
    case invalidCollectionName
    case collectionNameTaken
    case invalidQuery
    case unsupportedFormat
    case damagedPDF
    case damagedEPUB
    case protectedBook
    case formatMismatch
    case sourceMissing
}
