import SwiftUI

/// The table of contents, bookmarks, and highlights of the book.
struct ContentsPanel: View {
    private enum Tab: String, CaseIterable, Identifiable {
        case toc, bookmarks, highlights
        var id: String { rawValue }
    }

    @Environment(\.dismiss) private var dismiss
    let model: ReaderModel
    let editNote: (Highlight) -> Void
    @State private var tab = Tab.toc

    var body: some View {
        let text = model.text
        NavigationStack {
            Group {
                switch tab {
                case .toc: contents
                case .bookmarks: bookmarks
                case .highlights: highlights
                }
            }
            .safeAreaInset(edge: .top) {
                Picker("", selection: $tab) {
                    Text(text("ios.contents")).tag(Tab.toc)
                    Text(text("reader.bookmarks")).tag(Tab.bookmarks)
                    Text(text("reader.highlights")).tag(Tab.highlights)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
            }
            .navigationTitle(model.book.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { DoneButton(text: text) }
        }
        .presentationDetents([.medium, .large])
    }

    private func go(_ move: () -> Void) {
        model.jump(move)
        dismiss()
    }

    @ViewBuilder private var contents: some View {
        if model.contents.isEmpty {
            ContentUnavailableView(model.text("reader.noToc"), systemImage: "list.bullet")
        } else {
            ScrollViewReader { proxy in
                List(model.contents) { line in
                    Button {
                        go { model.show(line) }
                    } label: {
                        HStack {
                            Text(line.title.isEmpty ? model.text("reader.untitled") : line.title)
                                .fontWeight(line.id == current ? .semibold : .regular)
                                .foregroundStyle(
                                    line.id == current
                                        ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary))
                            Spacer()
                            if line.page > 0 {
                                Text("\(line.page)").foregroundStyle(.secondary).monospacedDigit()
                            }
                        }
                        .padding(.leading, CGFloat(line.depth) * 16)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
                .onAppear { if let current { proxy.scrollTo(current, anchor: .center) } }
            }
        }
    }

    private var current: Int? {
        if let pdf = model as? PDFReaderModel {
            return model.contents.last { $0.page <= pdf.page }?.id
        }
        return model.contents.first { $0.title == model.chapter }?.id
    }

    @ViewBuilder private var bookmarks: some View {
        if model.bookmarks.isEmpty {
            ContentUnavailableView(model.text("reader.noEpubBookmarks"), systemImage: "bookmark")
        } else {
            List {
                ForEach(model.bookmarks) { bookmark in
                    Button {
                        go { model.show(bookmark) }
                    } label: {
                        Label(place(of: bookmark), systemImage: "bookmark.fill")
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
                .onDelete { offsets in
                    offsets.map { model.bookmarks[$0] }.forEach(model.removeBookmark)
                }
            }
        }
    }

    private func place(of bookmark: Bookmark) -> String {
        bookmark.cfi.isEmpty
            ? model.text("app.pageLabel", ["page": bookmark.page])
            : "\(model.text("reader.sectionNumber", ["number": bookmark.page])) · "
                + "\(Int((bookmark.progress * 100).rounded()))%"
    }

    @ViewBuilder private var highlights: some View {
        if model.highlights.isEmpty {
            ContentUnavailableView(model.text("reader.noHighlights"), systemImage: "highlighter")
        } else {
            List {
                ForEach(model.highlights) { highlight in
                    Button {
                        go { model.show(highlight) }
                    } label: {
                        HStack(alignment: .top, spacing: 12) {
                            Capsule().fill(highlight.color.fill).frame(width: 4)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(highlight.text).lineLimit(4)
                                if !highlight.note.isEmpty {
                                    Label(highlight.note, systemImage: "note.text")
                                        .font(.callout).foregroundStyle(.secondary)
                                }
                                Text(
                                    model.text(
                                        highlight.cfi.isEmpty
                                            ? "app.pageLabel" : "reader.sectionNumber",
                                        ["page": highlight.page, "number": highlight.page])
                                )
                                .font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer(minLength: 0)
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .swipeActions {
                        Button(
                            model.text("reader.removeHighlight"), systemImage: "trash",
                            role: .destructive
                        ) { model.removeHighlight(highlight.id) }
                        Button(model.text("reader.note"), systemImage: "square.and.pencil") {
                            dismiss()
                            editNote(highlight)
                        }
                    }
                }
            }
        }
    }
}

struct DoneButton: ToolbarContent {
    @Environment(\.dismiss) private var dismiss
    let text: Localizer

    var body: some ToolbarContent {
        ToolbarItem(placement: .confirmationAction) {
            Button(text("ios.done"), systemImage: "checkmark") { dismiss() }
        }
    }
}

struct BookSearchPanel: View {
    @Environment(\.dismiss) private var dismiss
    let model: ReaderModel
    @State private var query = ""
    @State private var searched = ""
    @State private var matches: [SegmentMatch] = []
    @FocusState private var isFocused: Bool

    var body: some View {
        let text = model.text
        NavigationStack {
            Group {
                if searched.isEmpty {
                    ContentUnavailableView(
                        text("reader.searchPrompt"), systemImage: "magnifyingglass")
                } else if matches.isEmpty {
                    ContentUnavailableView(
                        text("reader.noResults", ["query": searched]),
                        systemImage: "magnifyingglass")
                } else {
                    List(matches) { match in
                        Button {
                            model.jump { model.show(match, query: searched) }
                            dismiss()
                        } label: {
                            SearchResultRow(
                                match: match, format: model.book.format, query: searched)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .safeAreaInset(edge: .top) {
                TextField(text("reader.searchPlaceholder"), text: $query)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .submitLabel(.search)
                    .focused($isFocused)
                    .padding(.horizontal)
            }
            .navigationTitle(text("reader.textSearch"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { DoneButton(text: text) }
        }
        .presentationDetents([.medium, .large])
        .onAppear { isFocused = true }
        .task(id: query) { await search() }
    }

    private func search() async {
        let query = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else {
            (matches, searched) = ([], "")
            return
        }
        try? await Task.sleep(for: .milliseconds(250))
        if Task.isCancelled { return }
        let store = model.store
        let id = model.book.id
        let found = await Task.detached { (try? store.search(query, in: id)) ?? [] }.value
        if Task.isCancelled { return }
        (matches, searched) = (found, query)
    }
}

/// Page layout, zoom, and binding for a PDF; page layout and text for an EPUB.
struct DisplayPanel: View {
    let model: ReaderModel

    var body: some View {
        let text = model.text
        NavigationStack {
            Form {
                Section {
                    LayoutPicker(
                        selection: Binding { model.layout } set: { model.setLayout($0) }
                    )
                    .pickerStyle(.segmented)
                } header: {
                    Text(text("reader.layoutHeading"))
                } footer: {
                    Text(text("ios.openingBookNote"))
                }
                if let pdf = model as? PDFReaderModel {
                    Section(text("reader.zoomHeading")) {
                        HStack {
                            Button(text("reader.fitPage")) { pdf.fitPage() }
                            Spacer()
                            Button(text("reader.fitWidth")) { pdf.fitWidth() }
                            Spacer()
                            Button(text("reader.zoomOut"), systemImage: "minus.magnifyingglass") {
                                pdf.zoom(by: 0.8)
                            }
                            .labelStyle(.iconOnly)
                            Button(text("reader.zoomIn"), systemImage: "plus.magnifyingglass") {
                                pdf.zoom(by: 1.25)
                            }
                            .labelStyle(.iconOnly)
                        }
                        .buttonStyle(.bordered)
                    }
                    Section {
                        Picker(
                            text("reader.bindingHeading"),
                            selection: Binding { pdf.binding } set: { pdf.setBinding($0) }
                        ) {
                            Text(text("reader.bindingLtr")).tag(BindingSide.leftToRight)
                            Text(text("reader.bindingRtl")).tag(BindingSide.rightToLeft)
                        }
                        .pickerStyle(.segmented)
                    } header: {
                        Text(text("reader.bindingHeading"))
                    } footer: {
                        Text(
                            text(
                                pdf.isRightToLeft ? "reader.bindingRtlNote" : "reader.bindingLtrNote"
                            ))
                    }
                } else {
                    Section(text("settings.epubText")) { EPUBTextControls() }
                }
            }
            .navigationTitle(text("reader.view"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { DoneButton(text: text) }
        }
        .presentationDetents([.medium, .large])
        .presentationBackgroundInteraction(.enabled(upThrough: .medium))
    }
}

struct NoteEditor: View {
    @Environment(\.dismiss) private var dismiss
    let model: ReaderModel
    let highlight: Highlight
    @State private var note = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        let text = model.text
        NavigationStack {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 10) {
                    Capsule().fill(highlight.color.fill).frame(width: 4)
                    Text(highlight.text).font(.callout).foregroundStyle(.secondary).lineLimit(3)
                }
                .fixedSize(horizontal: false, vertical: true)
                TextField(text("reader.notePlaceholder"), text: $note, axis: .vertical)
                    .focused($isFocused)
                Spacer()
            }
            .padding(20)
            .navigationTitle(text("reader.note"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(text("ios.cancel"), systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(text("ios.save"), systemImage: "checkmark") {
                        model.setNote(highlight.id, note)
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .interactiveDismissDisabled(note != highlight.note)
        .onAppear {
            note = highlight.note
            isFocused = true
        }
    }
}

struct FootnoteSheet: View {
    @Environment(\.dismiss) private var dismiss
    let model: ReaderModel
    let footnote: Footnote

    var body: some View {
        let text = model.text
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(footnote.paragraphs, id: \.self) { Text($0) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
            .navigationTitle(text("reader.footnote"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(text("reader.goToFootnote")) {
                        (model as? EPUBReaderModel)?.show(footnote)
                        dismiss()
                    }
                }
                DoneButton(text: text)
            }
        }
        .presentationDetents([.height(260), .large])
    }
}
