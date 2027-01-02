import SwiftUI

nonisolated enum ThemeMode: String, CaseIterable, Identifiable, Sendable {
    case system, light, dark
    var id: String { rawValue }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

nonisolated enum Accent: String, CaseIterable, Identifiable, Sendable {
    case evergreen, violet, ember, cobalt, coral, graphite
    var id: String { rawValue }
    var nameKey: String { "settings.accent\(rawValue.capitalized)" }

    /// The colors of the themes in frontend/src/app/global.css.
    func palette(_ scheme: ColorScheme) -> Palette {
        let isDark = scheme == .dark
        return switch self {
        case .evergreen:
            isDark
                ? Palette(0x6EE7B7, 0x0B1F18, tint: 0x0C271E, glow: 0x142018, base: 0x0E1311)
                : Palette(0x047857, 0xFFFFFF, tint: 0xC8E4D6, glow: 0xECEAD2, base: 0xE7EBE9)
        case .violet:
            isDark
                ? Palette(0xA78BFA, 0x17131F, tint: 0x23153B, glow: 0x1C1A26, base: 0x101014)
                : Palette(0x6D28D9, 0xFFFFFF, tint: 0xD2CBEC, glow: 0xF0E1E8, base: 0xE9E8EC)
        case .ember:
            isDark
                ? Palette(0xFDBA74, 0x1F140B, tint: 0x341C0F, glow: 0x201D13, base: 0x121110)
                : Palette(0xC2410C, 0xFFFFFF, tint: 0xEEDEC4, glow: 0xF2DAD0, base: 0xEDEAE6)
        case .cobalt:
            isDark
                ? Palette(0x93C5FD, 0x0B1424, tint: 0x111E3A, glow: 0x141A26, base: 0x0E1016)
                : Palette(0x1D4ED8, 0xFFFFFF, tint: 0xCCD7EC, glow: 0xE4E1F1, base: 0xE7E9EC)
        case .coral:
            isDark
                ? Palette(0xFDA4AF, 0x240C12, tint: 0x33111B, glow: 0x20181A, base: 0x120F10)
                : Palette(0xBE123C, 0xFFFFFF, tint: 0xEDD2D4, glow: 0xF4E6D6, base: 0xEEE8E8)
        case .graphite:
            isDark
                ? Palette(0xF4F4F5, 0x18181B, tint: 0x1A1B1C, glow: 0x131415, base: 0x0E0F10)
                : Palette(0x18181B, 0xFFFFFF, tint: 0xDCDCDC, glow: 0xF2F2F1, base: 0xEAEAEA)
        }
    }
}

nonisolated struct Palette: Sendable {
    let accent: Color
    let onAccent: Color
    let tint: Color
    let glow: Color
    let base: Color

    init(_ accent: UInt32, _ onAccent: UInt32, tint: UInt32, glow: UInt32, base: UInt32) {
        self.accent = Color(hex: accent)
        self.onAccent = Color(hex: onAccent)
        self.tint = Color(hex: tint)
        self.glow = Color(hex: glow)
        self.base = Color(hex: base)
    }
}

nonisolated extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255)
    }
}

nonisolated extension HighlightColor {
    var fill: Color {
        switch self {
        case .yellow: Color(hex: 0xFFD000)
        case .green: Color(hex: 0x4CC552)
        case .pink: Color(hex: 0xFF5CA0)
        case .purple: Color(hex: 0x9664FF)
        }
    }
}

/// The softly tinted background behind the library and the reader.
struct AmbientBackground: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(Preferences.self) private var preferences

    var body: some View {
        let palette = preferences.accent.palette(scheme)
        GeometryReader { proxy in
            let size = max(proxy.size.width, proxy.size.height)
            palette.base
                .overlay {
                    RadialGradient(
                        colors: [palette.tint, palette.tint.opacity(0)],
                        center: UnitPoint(x: 0.12, y: 0.08), startRadius: 0, endRadius: size * 0.6)
                }
                .overlay {
                    RadialGradient(
                        colors: [palette.glow, palette.glow.opacity(0)],
                        center: UnitPoint(x: 0.92, y: 0.95), startRadius: 0, endRadius: size * 0.55)
                }
        }
        .ignoresSafeArea()
    }
}
