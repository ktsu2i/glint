import SwiftUI

@Observable
final class LibrarySearchModel {
    var query = ""
    private(set) var titles: [Book] = []
    private(set) var matches: [LibraryMatch] = []
    /// The query the results belong to.
    private(set) var searched = ""

    var trimmed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }
    var isActive: Bool { !trimmed.isEmpty }

    func run(in library: LibraryModel) async {
        let query = trimmed
        guard !query.isEmpty else {
            (titles, matches, searched) = ([], [], "")
            return
        }
        try? await Task.sleep(for: .milliseconds(250))
        if Task.isCancelled { return }
        let store = library.store
        let found = await Task.detached { (try? store.searchLibrary(query)) ?? [] }.value
        if Task.isCancelled { return }
        titles = library.books.filter { $0.name.localizedStandardContains(query) }
        matches = found
        searched = query
    }
}

struct LibrarySearchResults: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    let search: LibrarySearchModel

    var body: some View {
        let text = preferences.text
        if search.searched.isEmpty {
            ProgressView(text("librarySearch.searchingFor", ["query": search.trimmed]))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if search.titles.isEmpty, search.matches.isEmpty {
            ContentUnavailableView(
                text("librarySearch.noResults", ["query": search.searched]),
                systemImage: "magnifyingglass")
        } else {
            List {
                if !search.titles.isEmpty {
                    Section(text("librarySearch.titleMatches")) {
                        ForEach(search.titles) { book in
                            Button {
                                library.open(book)
                            } label: {
                                HStack(spacing: 12) {
                                    BookCover(book: book).frame(width: 36)
                                    Text(book.name)
                                }
                            }
                        }
                    }
                }
                ForEach(search.matches) { match in
                    if let book = library.books.first(where: { $0.id == match.bookID }) {
                        Section {
                            ForEach(match.segments) { segment in
                                Button {
                                    library.open(book, at: (segment.page, search.searched))
                                } label: {
                                    SearchResultRow(
                                        match: segment, format: book.format, query: search.searched)
                                }
                            }
                        } header: {
                            HStack {
                                Text(book.name).lineLimit(1)
                                Spacer()
                                Text(text("librarySearch.totalMatches", ["count": match.total]))
                            }
                        }
                    }
                }
            }
            .buttonStyle(.plain)
            .scrollContentBackground(.hidden)
        }
    }
}

struct SearchResultRow: View {
    @Environment(Preferences.self) private var preferences
    let match: SegmentMatch
    let format: BookFormat
    let query: String

    var body: some View {
        let text = preferences.text
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(
                    match.heading.isEmpty || format == .pdf
                        ? text(
                            format == .pdf ? "app.pageLabel" : "reader.sectionNumber",
                            ["page": match.page, "number": match.page])
                        : match.heading
                )
                .fontWeight(.semibold)
                .lineLimit(1)
                Spacer()
                Text(text("reader.matches", ["count": match.count])).foregroundStyle(.secondary)
            }
            .font(.caption)
            Text(highlighted).font(.callout).lineLimit(4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
    }

    private var highlighted: AttributedString {
        var excerpt = AttributedString(match.excerpt)
        let terms = (try? SearchQuery(query).terms) ?? []
        for term in terms {
            var start = excerpt.startIndex
            while let range = excerpt[start...].range(of: term, options: .caseInsensitive) {
                excerpt[range].backgroundColor = HighlightColor.yellow.fill.opacity(0.35)
                excerpt[range].font = .callout.weight(.semibold)
                start = range.upperBound
            }
        }
        return excerpt
    }
}
