import UIKit

/// The app icons, named and grouped as in the desktop app's gallery.
struct AppIconGroup: Identifiable {
    let id: String
    let icons: [String]
    var nameKey: String { "icons.group.\(id)" }

    static let all: [AppIconGroup] = {
        let accents = Accent.allCases.map(\.rawValue)
        func finish(_ name: String) -> [String] { accents.map { "\(name)-\($0)" } }
        return [
            AppIconGroup(
                id: "basic", icons: accents + accents.map { "\($0)-light" } + finish("gradient")),
            AppIconGroup(id: "neon", icons: finish("neon")),
            AppIconGroup(id: "glass", icons: finish("glass")),
            AppIconGroup(id: "clay", icons: finish("clay")),
            AppIconGroup(
                id: "metal",
                icons: [
                    "gold-foil", "silver-foil", "copper-foil", "rose-gold-foil", "chrome",
                    "titanium",
                ]),
            AppIconGroup(id: "gems", icons: ["diamond", "emerald", "ruby"]),
            AppIconGroup(id: "materials", icons: ["marble", "walnut", "obsidian"]),
            AppIconGroup(id: "light", icons: ["holo", "aurora", "sunset"]),
            AppIconGroup(id: "specials", icons: ["riso", "pixel", "jelly"]),
        ]
    }()

    static let standard = "evergreen"

    static func name(of icon: String, _ text: Localizer) -> String {
        let parts = icon.split(separator: "-").map(String.init)
        if let accent = Accent(rawValue: parts[0]) {
            let color = text(accent.nameKey)
            return parts.count == 1 ? color : text("settings.appIconLight", ["color": color])
        }
        if parts.count == 2, let accent = Accent(rawValue: parts[1]) {
            return text("icons.finish.\(parts[0])", ["color": text(accent.nameKey)])
        }
        let camel = parts[0] + parts.dropFirst().map(\.capitalized).joined()
        return text("icons.name.\(camel)")
    }

    static func use(_ icon: String) async throws {
        try await UIApplication.shared.setAlternateIconName(
            icon == standard ? nil : "Icon-\(icon)")
    }
}
