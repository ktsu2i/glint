import SwiftUI

@main
struct GlintApp: App {
    @State private var state = AppState.load()

    var body: some Scene {
        WindowGroup {
            switch state {
            case .ready(let preferences, let library):
                RootView()
                    .environment(preferences)
                    .environment(library)
            case .failed(let message):
                ContentUnavailableView(
                    Localizer(.system)("error.loadLibrary"), systemImage: "books.vertical",
                    description: Text(message))
            }
        }
    }
}

private enum AppState {
    case ready(Preferences, LibraryModel)
    case failed(String)

    static func load() -> AppState {
        do {
            var directory = URL.applicationSupportDirectory.appending(path: "Glint")
            #if DEBUG
                // Interface tests start from an empty library of their own.
                if let name = ProcessInfo.processInfo.environment["GLINT_TEST_LIBRARY"] {
                    directory = URL.temporaryDirectory.appending(path: name)
                }
            #endif
            guard let migrations = Bundle.main.url(forResource: "migrations", withExtension: nil)
            else { return .failed("migrations") }
            let service = try BookService(directory: directory, migrations: migrations)
            let preferences = Preferences(store: service.store)
            return .ready(preferences, LibraryModel(service: service, preferences: preferences))
        } catch {
            return .failed("\(error)")
        }
    }
}

struct RootView: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library
    @Environment(\.colorScheme) private var systemScheme

    var body: some View {
        @Bindable var library = library
        let palette = preferences.accent.palette(preferences.theme.colorScheme ?? systemScheme)
        ZStack {
            if let book = library.openBook {
                ReaderScreen(book: book)
                    .id(book.id)
                    .transition(.opacity)
            } else {
                LibraryScreen()
                    .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: library.openBook?.id)
        .tint(palette.accent)
        .preferredColorScheme(preferences.theme.colorScheme)
        .environment(\.locale, Locale(identifier: preferences.language.rawValue))
        .alert(
            library.alert ?? "",
            isPresented: Binding { library.alert != nil } set: { if !$0 { library.alert = nil } }
        ) {
            Button("OK") {}
        }
        .onOpenURL { url in
            Task { await library.add([url], opens: true) }
        }
        #if DEBUG
            .task { await importTestBooks() }
        #endif
    }

    #if DEBUG
        private func importTestBooks() async {
            guard let list = ProcessInfo.processInfo.environment["GLINT_TEST_BOOKS"],
                library.books.isEmpty
            else { return }
            await library.add(list.split(separator: ":").map { URL(filePath: String($0)) })
        }
    #endif
}
