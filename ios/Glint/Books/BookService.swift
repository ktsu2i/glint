import CryptoKit
import PDFKit
import UIKit

/// Imports books into the app's own storage and prepares their covers and text.
nonisolated final class BookService: Sendable {
    let store: LibraryStore
    let directory: URL

    init(directory: URL, migrations: URL) throws {
        self.directory = directory
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        store = try LibraryStore(
            path: directory.appending(path: "library.sqlite3").path, migrations: migrations)
    }

    func file(of book: Book) -> URL { directory.appending(path: book.sourcePath) }

    func cover(of book: Book) -> URL? {
        book.coverStatus == .ready ? directory.appending(path: book.coverPath) : nil
    }

    func isAvailable(_ book: Book) -> Bool {
        FileManager.default.fileExists(atPath: file(of: book).path)
    }

    // MARK: Import

    private struct Inspection {
        let format: BookFormat
        let hash: String
        let size: Int
    }

    private func inspect(_ url: URL) throws -> Inspection {
        let data = try Data(contentsOf: url, options: .mappedIfSafe)
        let format: BookFormat
        switch url.pathExtension.lowercased() {
        case "pdf":
            guard data.prefix(1024).range(of: Data("%PDF-".utf8)) != nil,
                PDFDocument(url: url) != nil
            else { throw LibraryError.damagedPDF }
            format = .pdf
        case "epub":
            _ = try EPUBPackage(url: url)
            format = .epub
        default: throw LibraryError.unsupportedFormat
        }
        let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        return Inspection(format: format, hash: hash, size: data.count)
    }

    /// Copies a file into the library. A book that is already there is kept as it is,
    /// and gets its file back when it was missing.
    @discardableResult
    func add(_ url: URL) throws -> Book {
        let isScoped = url.startAccessingSecurityScopedResource()
        defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
        let inspection = try inspect(url)
        let title = url.deletingPathExtension().lastPathComponent
        if let known = try store.book(hash: inspection.hash) {
            if !isAvailable(known) { try copy(url, to: known.sourcePath) }
            return known
        }
        let id = UUID().uuidString.lowercased()
        let path = "books/\(id)/\(url.lastPathComponent)"
        try copy(url, to: path)
        do {
            try store.insertBook(
                id: id, title: title, sourcePath: path, hash: inspection.hash,
                format: inspection.format, size: inspection.size)
        } catch {
            try? FileManager.default.removeItem(at: directory.appending(path: "books/\(id)"))
            throw error
        }
        return try store.book(id)
    }

    func relink(_ book: Book, to url: URL) throws {
        let isScoped = url.startAccessingSecurityScopedResource()
        defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
        let inspection = try inspect(url)
        guard inspection.format == book.format else { throw LibraryError.formatMismatch }
        let path = "books/\(book.id)/\(url.lastPathComponent)"
        try copy(url, to: path)
        try store.relink(
            id: book.id, title: url.deletingPathExtension().lastPathComponent, sourcePath: path,
            hash: inspection.hash, size: inspection.size)
        if path != book.sourcePath { try? FileManager.default.removeItem(at: file(of: book)) }
    }

    private func copy(_ url: URL, to path: String) throws {
        let files = FileManager.default
        let target = directory.appending(path: path)
        let folder = target.deletingLastPathComponent()
        try files.createDirectory(at: folder, withIntermediateDirectories: true)
        let temporary = folder.appending(path: ".import-\(UUID().uuidString)")
        do {
            try files.copyItem(at: url, to: temporary)
            _ = try files.replaceItemAt(target, withItemAt: temporary)
        } catch {
            try? files.removeItem(at: temporary)
            throw error
        }
    }

    func remove(_ book: Book) throws {
        try store.removeBook(book.id)
        try? FileManager.default.removeItem(at: directory.appending(path: "books/\(book.id)"))
        if !book.coverPath.isEmpty {
            try? FileManager.default.removeItem(at: directory.appending(path: book.coverPath))
        }
    }

    // MARK: Preparation

    /// Makes the cover and the searchable text that a book still lacks. Stops between
    /// batches when the task is cancelled and continues from there the next time.
    func prepare(_ book: Book) throws {
        guard isAvailable(book) else { return }
        switch book.format {
        case .pdf:
            guard let document = PDFDocument(url: file(of: book)) else { return }
            if book.coverStatus == .pending { try makeCover(of: book, from: document) }
            try index(book, document)
        case .epub:
            let package = try EPUBPackage(url: file(of: book))
            if book.coverStatus == .pending {
                try saveCover(package.cover.flatMap(UIImage.init), of: book)
            }
            try index(book, package)
        }
    }

    private func makeCover(of book: Book, from document: PDFDocument) throws {
        let page = document.page(at: 0)
        let image = document.isLocked ? nil : page?.thumbnail(
            of: CGSize(width: 600, height: 900), for: .cropBox)
        try saveCover(image, of: book)
    }

    private func saveCover(_ image: UIImage?, of book: Book) throws {
        let scale = min(1, 900 / max(image?.size.height ?? 1, 1))
        let size = (image?.size).map { CGSize(width: $0.width * scale, height: $0.height * scale) }
        guard let size, let image = image?.preparingThumbnail(of: size),
            let data = image.jpegData(compressionQuality: 0.85)
        else {
            try store.setCover(book.id, path: "", status: .failed)
            return
        }
        let path = "covers/\(book.id)-\(book.fileHash.prefix(12)).jpg"
        let target = directory.appending(path: path)
        try FileManager.default.createDirectory(
            at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: target, options: .atomic)
        try store.setCover(book.id, path: path, status: .ready)
    }

    private func index(_ book: Book, _ document: PDFDocument) throws {
        let total = document.pageCount
        let contents = document.contentsLines()
        try index(book, total: total, batch: 16) { number in
            BookSegment(
                ordinal: number, kind: "page", location: "page:\(number)",
                heading: contents.headingPath(at: number),
                text: document.page(at: number - 1)?.string ?? "")
        }
    }

    private func index(_ book: Book, _ package: EPUBPackage) throws {
        try index(book, total: package.spine.count, batch: 50) { number in
            let section = package.section(number - 1)
            return BookSegment(
                ordinal: number, kind: "section", location: "spine:\(number - 1)",
                heading: section?.heading ?? "", text: section?.text ?? "")
        }
    }

    private func index(
        _ book: Book, total: Int, batch: Int, _ segment: (Int) -> BookSegment
    ) throws {
        var next = try store.segmentCount(of: book.id) + 1
        while next <= total {
            try Task.checkCancellation()
            let last = min(total, next + batch - 1)
            let segments = (next...last).map { number in autoreleasepool { segment(number) } }
            try store.saveSegments(segments, of: book.id, total: total)
            next = last + 1
        }
    }
}
