import SwiftUI

nonisolated enum EPUBFont: String, CaseIterable, Identifiable, Sendable {
    case original, serif, sans
    var id: String { rawValue }
    var nameKey: String { "reader.font\(rawValue.capitalized)" }
}

nonisolated enum Spacing: String, CaseIterable, Identifiable, Sendable {
    case narrow, normal, wide
    var id: String { rawValue }
    var nameKey: String { "reader.spacing\(rawValue.capitalized)" }
}

nonisolated enum LibrarySort: String, CaseIterable, Identifiable, Sendable {
    case recent, added, title, progress
    var id: String { rawValue }
    var nameKey: String { "librarySort.\(rawValue)" }
}

/// The app's settings, saved in the library database under the desktop app's keys.
@Observable
final class Preferences {
    static let readAloudRates = [0.8, 1, 1.25, 1.5]
    static let fontScales = 80...200

    var theme: ThemeMode { didSet { save("appearance.theme", theme.rawValue) } }
    var accent: Accent { didSet { save("appearance.accent", accent.rawValue) } }
    var icon: String { didSet { save("appearance.icon", icon) } }
    var language: AppLanguage {
        didSet {
            text = Localizer(language)
            save("application.language", language.rawValue)
        }
    }
    var sort: LibrarySort { didSet { save("library.sortOrder", sort.rawValue) } }
    var layout: PageLayout {
        didSet {
            save("reader.pageLayout", layout.rawValue)
            try? store.clearPageLayouts()
        }
    }
    var showsBarsOnOpen: Bool {
        didSet { save("reader.showBarsOnOpen", showsBarsOnOpen ? "true" : "false") }
    }
    var fontScale: Int { didSet { save("reader.epubFontScale", String(fontScale)) } }
    var font: EPUBFont { didSet { save("reader.epubFont", font.rawValue) } }
    var lineHeight: Spacing { didSet { save("reader.epubLineHeight", lineHeight.rawValue) } }
    var margin: Spacing { didSet { save("reader.epubMargin", margin.rawValue) } }
    /// Voice identifiers; empty picks a voice by the language of the text.
    var voice: String { didSet { save("readAloud.voice", voice) } }
    var japaneseVoice: String { didSet { save("readAloud.japaneseVoice", japaneseVoice) } }
    var rate: Double { didSet { save("readAloud.rate", String(rate)) } }

    private(set) var text: Localizer
    @ObservationIgnored private let store: LibraryStore

    init(store: LibraryStore) {
        self.store = store
        func saved(_ key: String) -> String? { try? store.setting(key) }
        func choice<T: RawRepresentable<String>>(_ key: String, _ fallback: T) -> T {
            saved(key).flatMap { T(rawValue: $0) } ?? fallback
        }
        let language = choice("application.language", AppLanguage.system)
        self.language = language
        text = Localizer(language)
        theme = choice("appearance.theme", .system)
        accent = choice("appearance.accent", .evergreen)
        icon = saved("appearance.icon") ?? "evergreen"
        sort = choice("library.sortOrder", .recent)
        // Unlike the desktop, spreads are the default: they only show on a wide screen.
        layout = choice("reader.pageLayout", .spread)
        showsBarsOnOpen = saved("reader.showBarsOnOpen") != "false"
        let scale = saved("reader.epubFontScale").flatMap(Int.init) ?? 100
        fontScale = Self.fontScales.contains(scale) ? scale : 100
        font = choice("reader.epubFont", .original)
        lineHeight = choice("reader.epubLineHeight", .normal)
        margin = choice("reader.epubMargin", .normal)
        voice = saved("readAloud.voice") ?? ""
        japaneseVoice = saved("readAloud.japaneseVoice") ?? ""
        let rate = saved("readAloud.rate").flatMap(Double.init) ?? 1
        self.rate = Self.readAloudRates.contains(rate) ? rate : 1
    }

    private func save(_ key: String, _ value: String) {
        do { try store.saveSetting(key, value) } catch { print("Saving \(key) failed: \(error)") }
    }
}
