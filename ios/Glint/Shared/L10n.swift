import Foundation

nonisolated enum AppLanguage: String, CaseIterable, Identifiable, Sendable {
    case english = "en"
    case japanese = "ja"
    var id: String { rawValue }
    var name: String { self == .english ? "English" : "日本語" }

    static var system: AppLanguage {
        Locale.preferredLanguages.first?.hasPrefix("ja") == true ? .japanese : .english
    }
}

/// The interface strings. Most come from the desktop app's dictionaries, exported to
/// web/locales by `pnpm build:ios`; the ones only iOS needs are below.
struct Localizer {
    let language: AppLanguage
    private let strings: [String: String]

    init(_ language: AppLanguage) {
        self.language = language
        let url = Bundle.main.url(
            forResource: language.rawValue, withExtension: "json", subdirectory: "web/locales")
        let shared = url.flatMap { try? Data(contentsOf: $0) }
            .flatMap { try? JSONDecoder().decode([String: String].self, from: $0) }
        let own = Self.own.mapValues { language == .english ? $0.0 : $0.1 }
        strings = (shared ?? [:]).merging(own) { _, own in own }
    }

    func callAsFunction(_ key: String, _ values: KeyValuePairs<String, Any> = [:]) -> String {
        var text = strings[key] ?? key
        for (name, value) in values {
            text = text.replacing("{\(name)}", with: "\(value)")
        }
        return text
    }

    /// A string with a form for one and a form for many.
    func count(_ key: String, _ count: Int) -> String {
        self("\(key)_\(count == 1 ? "one" : "other")", ["count": count])
    }

    private static let own: [String: (String, String)] = [
        "ios.contents": ("Contents", "目次"),
        "ios.done": ("Done", "完了"),
        "ios.cancel": ("Cancel", "キャンセル"),
        "ios.save": ("Save", "保存"),
        "ios.settings": ("Settings", "設定"),
        "ios.openingBookNote": (
            "A spread shows two pages when the screen is wide enough, such as an open iPhone Duo. Tap the middle of a page to show or hide the toolbars.",
            "見開きは、iPhone Duo を開いたときなど、画面の幅が足りる場合に2ページを並べます。ページの中央をタップするとツールバーが切り替わります。"
        ),
        "ios.collectionEmpty": (
            "No books in this collection yet. Touch and hold a book to add it.",
            "このコレクションにはまだ本がありません。本を長押しすると追加できます。"
        ),
        "ios.preparing": ("Preparing search…", "検索の準備をしています…"),
        "ios.removeMessage": (
            "Its highlights, notes, and bookmarks are removed too.",
            "ハイライト、メモ、しおりも削除されます。"
        ),
        "ios.deleteCollectionMessage": (
            "The books stay in your library.", "本は本棚に残ります。"
        ),
        "ios.error.unsupported": (
            "Glint opens PDF and EPUB files.", "Glint で開けるのは PDF と EPUB です。"
        ),
        "ios.error.protected": (
            "DRM-protected EPUB files are not supported.", "DRM 保護された EPUB には対応していません。"
        ),
        "ios.error.epub": (
            "This EPUB is damaged and cannot be opened.", "この EPUB は壊れているため開けません。"
        ),
        "ios.error.format": (
            "Choose a file of the same format.", "同じ形式のファイルを選んでください。"
        ),
        "ios.error.collectionName": (
            "Enter a name of up to 100 characters.", "100文字以内で名前を入力してください。"
        ),
        "ios.error.collectionTaken": (
            "A collection with this name already exists.", "同じ名前のコレクションがあります。"
        ),
        "ios.locked": (
            "Enter the password for this PDF.", "この PDF のパスワードを入力してください。"
        ),
        "ios.password": ("Password", "パスワード"),
        "ios.open": ("Open", "開く"),
        "ios.more": ("More", "その他"),
    ]
}

extension Localizer {
    /// What to tell the reader about a failure, or a fallback for unexpected ones.
    func message(for error: any Error, fallback: String) -> String {
        switch error as? LibraryError {
        case .unsupportedFormat: self("ios.error.unsupported")
        case .protectedBook: self("ios.error.protected")
        case .damagedPDF: self("error.brokenPdf")
        case .damagedEPUB: self("ios.error.epub")
        case .formatMismatch: self("ios.error.format")
        case .invalidCollectionName: self("ios.error.collectionName")
        case .collectionNameTaken: self("ios.error.collectionTaken")
        case .sourceMissing: self("library.missingFile")
        default: self(fallback)
        }
    }
}
