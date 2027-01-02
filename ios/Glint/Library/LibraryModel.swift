import SwiftUI

nonisolated struct LibraryFilter: Equatable, Sendable {
    enum Status: String, CaseIterable, Identifiable, Sendable {
        case any, reading, unread, finished
        var id: String { rawValue }
        var nameKey: String { "libraryFilter.\(rawValue)" }
    }
    enum Format: String, CaseIterable, Identifiable, Sendable {
        case any, pdf, epub
        var id: String { rawValue }
        var nameKey: String { "libraryFilter.\(rawValue)" }
    }

    var status = Status.any
    var format = Format.any
    var isActive: Bool { self != LibraryFilter() }

    func includes(_ book: Book) -> Bool {
        let bookStatus: Status =
            book.lastOpenedAt.isEmpty ? .unread : book.progress >= 1 ? .finished : .reading
        return (status == .any || status == bookStatus)
            && (format == .any || format.rawValue == book.format.rawValue)
    }
}

nonisolated extension [Book] {
    func sorted(by order: LibrarySort) -> [Book] {
        // ISO 8601 timestamps sort as text, and an empty one is the oldest.
        func isMoreRecent(_ a: Book, _ b: Book) -> Bool {
            (a.lastOpenedAt, a.importedAt) > (b.lastOpenedAt, b.importedAt)
        }
        return sorted { a, b in
            switch order {
            case .recent: break
            case .added where a.importedAt != b.importedAt: return a.importedAt > b.importedAt
            case .title:
                let order = a.name.localizedStandardCompare(b.name)
                if order != .orderedSame { return order == .orderedAscending }
            case .progress where a.progress != b.progress: return a.progress > b.progress
            default: break
            }
            return isMoreRecent(a, b)
        }
    }
}

/// The library as the screens show it, and what readers do to it.
@Observable
final class LibraryModel {
    let service: BookService
    private let preferences: Preferences
    private(set) var books: [Book] = []
    private(set) var collections: [BookCollection] = []
    private(set) var preparing: Set<String> = []
    private(set) var isImporting = false
    /// Nil shows the whole library.
    var collectionID: Int64?
    var filter = LibraryFilter()
    var alert: String?
    var openBook: Book?
    /// Where to open the book, when it comes from a search result.
    private(set) var openTarget: (page: Int, query: String)?
    @ObservationIgnored private var preparation: Task<Void, Never>?

    init(service: BookService, preferences: Preferences) {
        self.service = service
        self.preferences = preferences
        reload()
        prepareBooks()
    }

    var store: LibraryStore { service.store }
    var collection: BookCollection? { collections.first { $0.id == collectionID } }

    var visibleBooks: [Book] {
        let shelf = collection.map { shelf in books.filter { shelf.bookIDs.contains($0.id) } }
        return (shelf ?? books).filter(filter.includes).sorted(by: preferences.sort)
    }

    /// The book to go on with: the last one opened that is not finished.
    var currentBook: Book? {
        books.filter { !$0.lastOpenedAt.isEmpty && $0.progress < 1 }.sorted(by: .recent).first
    }

    func reload() {
        attempt("error.loadLibrary") {
            books = try store.allBooks()
            collections = try store.collections()
        }
    }

    @discardableResult
    func attempt(_ fallback: String, _ action: () throws -> Void) -> Bool {
        do {
            try action()
            return true
        } catch {
            alert = preferences.text.message(for: error, fallback: fallback)
            return false
        }
    }

    // MARK: Books

    /// Adds files, and opens the book when there is only one and `opens` is set.
    func add(_ urls: [URL], opens: Bool = false) async {
        guard !urls.isEmpty else { return }
        isImporting = true
        let service = service
        var added: [Book] = []
        var failures: [any Error] = []
        for url in urls {
            do {
                added.append(try await Task.detached { try service.add(url) }.value)
            } catch {
                failures.append(error)
            }
        }
        isImporting = false
        reload()
        prepareBooks()
        if let failure = failures.first {
            alert =
                urls.count == 1
                ? preferences.text.message(for: failure, fallback: "error.addBook")
                : preferences.text("error.addSomeBooks")
        }
        if opens, let book = added.first, urls.count == 1 { open(book) }
    }

    func open(_ book: Book, at target: (page: Int, query: String)? = nil) {
        guard service.isAvailable(book) else {
            alert = preferences.text("library.missingFile")
            return
        }
        attempt("error.openBook") {
            try store.markOpened(book.id)
            reload()
            openTarget = target
            openBook = try store.book(book.id)
        }
    }

    func closeBook() {
        openBook = nil
        openTarget = nil
        reload()
    }

    func rename(_ book: Book, to name: String) {
        attempt("error.renameBook") { try store.rename(book.id, to: name) }
        reload()
    }

    func remove(_ book: Book) {
        attempt("error.removeBook") { try service.remove(book) }
        reload()
    }

    func relink(_ book: Book, to url: URL) async {
        let service = service
        do {
            try await Task.detached { try service.relink(book, to: url) }.value
        } catch {
            alert = preferences.text.message(for: error, fallback: "error.relinkBook")
        }
        reload()
        prepareBooks()
    }

    /// Makes missing covers and search text in the background, one book at a time.
    private func prepareBooks() {
        let earlier = preparation
        earlier?.cancel()
        let service = service
        preparation = Task {
            await earlier?.value
            for book in books {
                if Task.isCancelled { return }
                let indexed = (try? service.store.segmentCount(of: book.id)) ?? 0
                if book.coverStatus != .pending, book.pageCount > 0, indexed >= book.pageCount {
                    continue
                }
                preparing.insert(book.id)
                let work = Task.detached(priority: .utility) { try service.prepare(book) }
                await withTaskCancellationHandler {
                    do { try await work.value } catch is CancellationError {} catch {
                        print("Preparing \(book.id) failed: \(error)")
                    }
                } onCancel: {
                    work.cancel()
                }
                preparing.remove(book.id)
                reload()
            }
        }
    }

    // MARK: Collections

    func createCollection(_ name: String, with book: Book? = nil) {
        attempt("error.saveCollection") {
            let id = try store.createCollection(name)
            if let book { try store.setMembership(of: book.id, in: id, true) }
        }
        reload()
    }

    func renameCollection(_ id: Int64, to name: String) {
        attempt("error.saveCollection") { try store.renameCollection(id, to: name) }
        reload()
    }

    func removeCollection(_ id: Int64) {
        attempt("error.saveCollection") { try store.removeCollection(id) }
        if collectionID == id { collectionID = nil }
        reload()
    }

    func toggle(_ book: Book, in collection: BookCollection) {
        attempt("error.saveCollection") {
            try store.setMembership(
                of: book.id, in: collection.id, !collection.bookIDs.contains(book.id))
        }
        reload()
    }
}
