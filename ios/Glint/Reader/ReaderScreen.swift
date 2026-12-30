import SwiftUI

struct ReaderScreen: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    let book: Book
    @State private var model: ReaderModel?

    var body: some View {
        ZStack {
            AmbientBackground()
            if let model { ReaderView(model: model) }
        }
        .task {
            guard model == nil else { return }
            let target = library.openTarget
            model =
                switch book.format {
                case .pdf:
                    PDFReaderModel(
                        book: book, target: target, library: library, preferences: preferences)
                case .epub:
                    EPUBReaderModel(
                        book: book, target: target, library: library, preferences: preferences)
                }
        }
    }
}

enum ReaderPanel: String, Identifiable {
    case contents, search, display
    var id: String { rawValue }
}

private struct ReaderView: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.scenePhase) private var phase
    let model: ReaderModel
    @State private var panel: ReaderPanel?
    @State private var note: Highlight?
    @State private var password = ""

    var body: some View {
        let text = model.text
        @Bindable var model = model
        ZStack {
            page
                .onGeometryChange(for: CGSize.self, of: \.size) { model.resize($0) }
            if let failure = model.failure {
                ContentUnavailableView(failure, systemImage: "exclamationmark.triangle")
            } else if !model.isReady {
                ProgressView()
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) { Color.clear.frame(height: 4) }
        .overlay(alignment: .top) {
            if model.showsBars || model.failure != nil {
                ReaderTopBar(model: model, panel: $panel)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .overlay(alignment: .bottom) { bottom }
        .background { keyboardShortcuts }
        .statusBarHidden(!model.showsBars)
        .persistentSystemOverlays(model.showsBars ? .automatic : .hidden)
        .sheet(item: $panel) { panel in
            switch panel {
            case .contents: ContentsPanel(model: model, editNote: { note = $0 })
            case .search: BookSearchPanel(model: model)
            case .display: DisplayPanel(model: model)
            }
        }
        .sheet(item: $note) { NoteEditor(model: model, highlight: $0) }
        .sheet(item: $model.footnote) { FootnoteSheet(model: model, footnote: $0) }
        .alert(text("ios.locked"), isPresented: lockedPDF) {
            SecureField(text("ios.password"), text: $password)
            Button(text("ios.cancel"), role: .cancel) { model.close() }
            Button(text("ios.open")) {
                let isOpen = (model as? PDFReaderModel)?.unlock(password) ?? true
                password = ""
                if !isOpen { model.close() }
            }
        }
        .onChange(of: scheme, initial: true) { (model as? EPUBReaderModel)?.setDark(scheme == .dark) }
        .onChange(of: textSettings) { model.displayChanged() }
    }

    private var lockedPDF: Binding<Bool> {
        Binding { (model as? PDFReaderModel)?.isLocked == true } set: { _ in }
    }

    private var textSettings: [String] {
        let preferences = model.preferences
        return [
            String(preferences.fontScale), preferences.font.rawValue,
            preferences.lineHeight.rawValue, preferences.margin.rawValue,
        ]
    }

    @ViewBuilder private var page: some View {
        if let pdf = model as? PDFReaderModel {
            PDFPageView(model: pdf)
        } else if let epub = model as? EPUBReaderModel {
            EPUBPageView(model: epub)
        }
    }

    @ViewBuilder private var bottom: some View {
        VStack(spacing: 10) {
            if model.selection != nil || model.activeHighlight != nil {
                HighlightBar(model: model, editNote: { note = $0 })
                    .transition(.scale(scale: 0.9).combined(with: .opacity))
            }
            if model.showsBars, model.isReady {
                ReaderBottomBar(model: model, panel: $panel)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.18), value: model.selection != nil)
        .animation(.easeOut(duration: 0.18), value: model.activeHighlightID)
        .padding(.horizontal, 12)
        .padding(.bottom, 6)
    }

    private var keyboardShortcuts: some View {
        Group {
            Button("") { model.turn(left: true) }.keyboardShortcut(.leftArrow, modifiers: [])
            Button("") { model.turn(left: false) }.keyboardShortcut(.rightArrow, modifiers: [])
            Button("") { Task { _ = await model.turnPage(forward: true) } }
                .keyboardShortcut(.space, modifiers: [])
            Button("") { panel = .search }.keyboardShortcut("f")
            Button("") { model.toggleBookmark() }.keyboardShortcut("d")
            Button("") { model.close() }.keyboardShortcut("w")
        }
        .opacity(0)
        .accessibilityHidden(true)
    }
}

private struct ReaderTopBar: View {
    let model: ReaderModel
    @Binding var panel: ReaderPanel?

    var body: some View {
        let text = model.text
        let isBookmarked = !model.pageBookmarks.isEmpty
        HStack(spacing: 10) {
            BarButton(text("reader.backToLibrary"), "chevron.backward") { model.close() }
                .glassEffect(.regular.interactive(), in: .circle)
            Text(model.book.name)
                .font(.subheadline.weight(.semibold))
                .lineLimit(1)
                .padding(.horizontal, 14)
                .frame(height: 44)
                // A page can reach under the bar, so the title needs a surface of its own.
                .glassEffect(.regular, in: .capsule)
                .frame(maxWidth: .infinity)
            HStack(spacing: 0) {
                BarButton(text("reader.openSearch"), "magnifyingglass") { panel = .search }
                BarButton(
                    text(isBookmarked ? "reader.removeBookmarkHere" : "reader.saveBookmarkHere"),
                    isBookmarked ? "bookmark.fill" : "bookmark"
                ) { model.toggleBookmark() }
                BarButton(text("reader.view"), "textformat.size") { panel = .display }
            }
            .glassEffect(.regular.interactive(), in: .capsule)
            .disabled(!model.isReady)
        }
        .padding(.horizontal, 12)
        .padding(.top, 2)
    }
}

private struct ReaderBottomBar: View {
    let model: ReaderModel
    @Binding var panel: ReaderPanel?
    @State private var dragged: Double?
    @State private var draggedLabel = ""

    var body: some View {
        let text = model.text
        VStack(spacing: 10) {
            if !model.back.isEmpty || !model.forward.isEmpty {
                HStack {
                    if let place = model.back.last, place != model.place {
                        historyButton("reader.backTo", place, "arrow.uturn.backward") {
                            model.goBack()
                        }
                    }
                    Spacer()
                    if let place = model.forward.last, place != model.place {
                        historyButton("reader.forwardTo", place, "arrow.uturn.forward") {
                            model.goForward()
                        }
                    }
                }
            }
            HStack(spacing: 6) {
                BarButton(text("reader.openToc"), "list.bullet") { panel = .contents }
                VStack(spacing: 2) {
                    Slider(
                        value: Binding {
                            dragged ?? model.progress
                        } set: {
                            dragged = $0
                        }
                    ) { isEditing in
                        if !isEditing, let target = dragged {
                            model.jump { model.show(progress: target) }
                            dragged = nil
                        }
                    }
                    .environment(
                        \.layoutDirection, model.isRightToLeft ? .rightToLeft : .leftToRight
                    )
                    .accessibilityLabel(text("reader.progressSlider"))
                    HStack {
                        Text(dragged == nil ? model.chapter : draggedLabel).lineLimit(1)
                        Spacer()
                        Text(model.positionLabel).monospacedDigit()
                            .accessibilityIdentifier("position")
                    }
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                }
                BarButton(
                    text(model.speech.isActive ? "reader.stopReadAloud" : "reader.startReadAloud"),
                    model.speech.isActive ? "stop.fill" : "speaker.wave.2"
                ) { model.toggleSpeech() }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 6)
            .glassEffect(.regular, in: .rect(cornerRadius: 26))
        }
        .frame(maxWidth: 680)
        .task(id: dragged) {
            if let dragged { draggedLabel = await model.label(at: dragged) }
        }
    }

    private func historyButton(
        _ key: String, _ place: Place, _ symbol: String, _ action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Label(model.text(key, ["place": model.label(of: place)]), systemImage: symbol)
                .font(.caption.weight(.medium))
        }
        .buttonStyle(.glass)
    }
}

struct BarButton: View {
    let title: String
    let symbol: String
    let action: () -> Void

    init(_ title: String, _ symbol: String, action: @escaping () -> Void) {
        self.title = title
        self.symbol = symbol
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.body.weight(.medium))
                .frame(width: 44, height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }
}

/// Colors for selected text, or everything there is to do with a tapped highlight.
private struct HighlightBar: View {
    let model: ReaderModel
    let editNote: (Highlight) -> Void

    var body: some View {
        let text = model.text
        let active = model.activeHighlight
        VStack(alignment: .leading, spacing: 4) {
            if let active, !active.note.isEmpty {
                Text(active.note).font(.callout).lineLimit(4)
                    .padding(.horizontal, 12).padding(.top, 8)
            }
            HStack(spacing: 2) {
                ForEach(HighlightColor.allCases) { color in
                    Button {
                        if let active {
                            model.recolor(active.id, color)
                        } else {
                            model.highlightSelection(color)
                        }
                    } label: {
                        Circle().fill(color.fill).frame(width: 26, height: 26)
                            .overlay {
                                if active?.color == color {
                                    Image(systemName: "checkmark").font(.caption.bold())
                                        .foregroundStyle(.black)
                                }
                            }
                            .frame(width: 44, height: 44)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(
                        text(
                            active == nil ? "reader.highlightIn" : "reader.changeHighlightColor",
                            ["color": text("reader.color.\(color.rawValue)")]))
                }
                if let active {
                    BarButton(
                        text(active.note.isEmpty ? "reader.addNote" : "reader.editNote"),
                        "square.and.pencil"
                    ) { editNote(active) }
                    BarButton(text("reader.removeHighlight"), "trash") {
                        model.removeHighlight(active.id)
                    }
                }
            }
        }
        .padding(.horizontal, 8)
        .fixedSize(horizontal: active?.note.isEmpty ?? true, vertical: true)
        .frame(maxWidth: active?.note.isEmpty ?? true ? nil : 420)
        .glassEffect(.regular, in: .rect(cornerRadius: 24))
    }
}
