import SwiftUI
import UniformTypeIdentifiers

struct LibraryScreen: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    @State private var isAdding = false
    @State private var isShowingSettings = false
    @State private var isNamingCollection = false
    @State private var renamedCollection: BookCollection?
    @State private var removedCollection: BookCollection?
    @State private var name = ""
    @State private var search = LibrarySearchModel()

    var body: some View {
        let text = preferences.text
        NavigationStack {
            Group {
                if search.isActive {
                    LibrarySearchResults(search: search)
                } else {
                    shelf
                }
            }
            .background { AmbientBackground() }
            .navigationTitle(library.collection?.name ?? text("app.library"))
            .toolbar { toolbar }
            .searchable(text: $search.query, prompt: text("librarySearch.placeholder"))
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
        }
        .task(id: search.query) { await search.run(in: library) }
        .fileImporter(
            isPresented: $isAdding, allowedContentTypes: [.pdf, .epub],
            allowsMultipleSelection: true
        ) { result in
            if case .success(let urls) = result { Task { await library.add(urls) } }
        }
        .sheet(isPresented: $isShowingSettings) { SettingsScreen() }
        .alert(text("collections.create"), isPresented: $isNamingCollection) {
            TextField(text("collections.nameInput"), text: $name)
            Button(text("ios.cancel"), role: .cancel) {}
            Button(text("ios.save")) { library.createCollection(name) }
        }
        .alert(
            text("collections.rename"), isPresented: $renamedCollection.isPresent(),
            presenting: renamedCollection
        ) { collection in
            TextField(text("collections.nameInput"), text: $name)
            Button(text("ios.cancel"), role: .cancel) {}
            Button(text("ios.save")) { library.renameCollection(collection.id, to: name) }
        }
        .alert(
            text("collections.delete"), isPresented: $removedCollection.isPresent(),
            presenting: removedCollection
        ) { collection in
            Button(text("ios.cancel"), role: .cancel) {}
            Button(text("collections.delete"), role: .destructive) {
                library.removeCollection(collection.id)
            }
        } message: { _ in
            Text(text("ios.deleteCollectionMessage"))
        }
    }

    @ViewBuilder private var shelf: some View {
        let text = preferences.text
        let books = library.visibleBooks
        if library.books.isEmpty {
            ContentUnavailableView {
                Label(text("library.emptyTitle"), systemImage: "books.vertical")
            } description: {
                Text(text("library.emptyBody"))
            } actions: {
                Button(text("app.addBook")) { isAdding = true }
                    .buttonStyle(.glassProminent)
            }
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if library.collection == nil, !library.filter.isActive,
                        let book = library.currentBook
                    {
                        ContinueCard(book: book)
                    }
                    CollectionBar(create: startNaming)
                    if books.isEmpty {
                        Text(
                            text(
                                library.filter.isActive
                                    ? "library.noFilterMatches" : "ios.collectionEmpty")
                        )
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 60)
                    }
                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: 104, maximum: 170), spacing: 18)],
                        alignment: .leading, spacing: 24
                    ) {
                        ForEach(books) { BookTile(book: $0) }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
        }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        @Bindable var library = library
        @Bindable var preferences = preferences
        let text = preferences.text
        ToolbarItem(placement: .topBarLeading) {
            Button(text("ios.settings"), systemImage: "gearshape") { isShowingSettings = true }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            Menu {
                Picker(text("librarySort.heading"), selection: $preferences.sort) {
                    ForEach(LibrarySort.allCases) { Text(text($0.nameKey)).tag($0) }
                }
                .pickerStyle(.menu)
                Picker(text("libraryFilter.status"), selection: $library.filter.status) {
                    ForEach(LibraryFilter.Status.allCases) { Text(text($0.nameKey)).tag($0) }
                }
                .pickerStyle(.menu)
                Picker(text("libraryFilter.format"), selection: $library.filter.format) {
                    ForEach(LibraryFilter.Format.allCases) { Text(text($0.nameKey)).tag($0) }
                }
                .pickerStyle(.menu)
                if library.filter.isActive {
                    Button(text("libraryFilter.clear"), systemImage: "xmark.circle") {
                        library.filter = LibraryFilter()
                    }
                }
                if let collection = library.collection {
                    Section(collection.name) {
                        Button(text("collections.rename"), systemImage: "pencil") {
                            name = collection.name
                            renamedCollection = collection
                        }
                        Button(
                            text("collections.delete"), systemImage: "trash", role: .destructive
                        ) { removedCollection = collection }
                    }
                }
            } label: {
                Label(
                    text("libraryFilter.open"),
                    systemImage: library.filter.isActive
                        ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease")
            }
            Button(text("app.addBook"), systemImage: "plus") { isAdding = true }
                .disabled(library.isImporting)
        }
    }

    private func startNaming() {
        name = ""
        isNamingCollection = true
    }
}

extension Binding {
    /// Whether an optional has a value, for presenting something with it.
    func isPresent<Wrapped>() -> Binding<Bool> where Value == Wrapped? {
        Binding<Bool> { wrappedValue != nil } set: { if !$0 { wrappedValue = nil } }
    }
}

private struct CollectionBar: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    @Environment(\.colorScheme) private var scheme
    let create: () -> Void

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                chip(preferences.text("libraryShelf.all"), id: nil)
                ForEach(library.collections) { chip($0.name, id: $0.id) }
                Button(action: create) {
                    Image(systemName: "plus").frame(minHeight: 20)
                }
                .buttonStyle(.glass)
                .accessibilityLabel(preferences.text("collections.create"))
            }
            .padding(.vertical, 2)
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    }

    @ViewBuilder private func chip(_ name: String, id: Int64?) -> some View {
        let button = Button(name) { library.collectionID = id }
        if library.collectionID == id {
            button.buttonStyle(.glassProminent)
                .foregroundStyle(preferences.accent.palette(scheme).onAccent)
                .accessibilityAddTraits(.isSelected)
        } else {
            button.buttonStyle(.glass)
        }
    }
}

struct BookCover: View {
    @Environment(LibraryModel.self) private var library
    let book: Book

    var body: some View {
        let image = library.service.cover(of: book).flatMap { UIImage(contentsOfFile: $0.path) }
        Color.clear
            .aspectRatio(0.7, contentMode: .fit)
            .overlay(alignment: .bottom) {
                if let image {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFit()
                        .clipShape(.rect(cornerRadius: 5))
                        .shadow(color: .black.opacity(0.22), radius: 7, y: 4)
                } else {
                    RoundedRectangle(cornerRadius: 5)
                        .fill(.background.secondary)
                        .overlay {
                            VStack(spacing: 8) {
                                Image(systemName: "book.closed")
                                Text(book.name).font(.caption2).lineLimit(4)
                                    .multilineTextAlignment(.center)
                            }
                            .foregroundStyle(.secondary)
                            .padding(8)
                        }
                        .shadow(color: .black.opacity(0.15), radius: 6, y: 3)
                }
            }
            .accessibilityHidden(true)
    }
}

private struct ContinueCard: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    let book: Book

    var body: some View {
        let text = preferences.text
        Button {
            library.open(book)
        } label: {
            HStack(spacing: 16) {
                BookCover(book: book).frame(width: 62)
                VStack(alignment: .leading, spacing: 6) {
                    Text(text("library.continue"))
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tint)
                    Text(book.name)
                        .font(.headline)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                    ProgressView(value: book.progress)
                    Text(book.progressLabel(text)).font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
            }
            .padding(16)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular, in: .rect(cornerRadius: 22))
        .accessibilityLabel(text("library.continueBook", ["title": book.name]))
    }
}

extension Book {
    func progressLabel(_ text: Localizer) -> String {
        if lastOpenedAt.isEmpty { return text("library.neverOpened") }
        return format == .pdf && pageCount > 0
            ? text("library.pageProgress", ["current": lastPage, "total": pageCount])
            : text("library.percentRead", ["percent": Int((progress * 100).rounded())])
    }
}

private struct BookTile: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    let book: Book
    @State private var isRenaming = false
    @State private var isRemoving = false
    @State private var isRelinking = false
    @State private var isNamingCollection = false
    @State private var name = ""

    var body: some View {
        let text = preferences.text
        let isAvailable = library.service.isAvailable(book)
        Button {
            if isAvailable { library.open(book) } else { isRelinking = true }
        } label: {
            VStack(alignment: .leading, spacing: 8) {
                BookCover(book: book).opacity(isAvailable ? 1 : 0.45)
                Text(book.name)
                    .font(.footnote.weight(.medium))
                    .lineLimit(2, reservesSpace: true)
                    .multilineTextAlignment(.leading)
                HStack(spacing: 5) {
                    if library.preparing.contains(book.id) {
                        ProgressView().controlSize(.mini)
                            .accessibilityLabel(text("ios.preparing"))
                    }
                    Text(isAvailable ? book.progressLabel(text) : text("library.missingFile"))
                        .lineLimit(1)
                }
                .font(.caption2)
                .foregroundStyle(.secondary)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(text("library.openBook", ["title": book.name]))
        .contextMenu { menu }
        .alert(text("library.rename"), isPresented: $isRenaming) {
            TextField(book.title, text: $name)
            Button(text("ios.cancel"), role: .cancel) {}
            Button(text("ios.save")) { library.rename(book, to: name) }
        }
        .alert(text("collections.create"), isPresented: $isNamingCollection) {
            TextField(text("collections.nameInput"), text: $name)
            Button(text("ios.cancel"), role: .cancel) {}
            Button(text("ios.save")) { library.createCollection(name, with: book) }
        }
        .confirmationDialog(
            text("library.removeFromLibrary"), isPresented: $isRemoving, titleVisibility: .visible
        ) {
            Button(text("library.remove"), role: .destructive) { library.remove(book) }
        } message: {
            Text(text("ios.removeMessage"))
        }
        .fileImporter(
            isPresented: $isRelinking, allowedContentTypes: [book.format == .pdf ? .pdf : .epub]
        ) { result in
            if case .success(let url) = result { Task { await library.relink(book, to: url) } }
        }
    }

    @ViewBuilder private var menu: some View {
        let text = preferences.text
        Menu(text("collections.addTo"), systemImage: "folder") {
            ForEach(library.collections) { collection in
                Toggle(
                    collection.name,
                    isOn: Binding {
                        collection.bookIDs.contains(book.id)
                    } set: { _ in
                        library.toggle(book, in: collection)
                    })
            }
            Button(text("collections.create"), systemImage: "plus") {
                name = ""
                isNamingCollection = true
            }
        }
        Button(text("library.rename"), systemImage: "pencil") {
            name = book.name
            isRenaming = true
        }
        Button(text("library.chooseFileAgain"), systemImage: "arrow.triangle.2.circlepath") {
            isRelinking = true
        }
        Button(text("library.removeFromLibrary"), systemImage: "trash", role: .destructive) {
            isRemoving = true
        }
    }
}
