import AVFoundation
import SwiftUI

struct SettingsScreen: View {
    @Environment(Preferences.self) private var preferences
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        @Bindable var preferences = preferences
        let text = preferences.text
        NavigationStack {
            Form {
                Section {
                    Picker(text("settings.theme"), selection: $preferences.theme) {
                        ForEach(ThemeMode.allCases) {
                            Text(text("settings.theme\($0.rawValue.capitalized)")).tag($0)
                        }
                    }
                    AccentPicker()
                    NavigationLink {
                        AppIconGallery()
                    } label: {
                        LabeledContent(
                            text("settings.appIcon"),
                            value: AppIconGroup.name(of: preferences.icon, text))
                    }
                } header: {
                    Text(text("settings.appearance"))
                } footer: {
                    Text(text("settings.themeNote"))
                }

                Section {
                    LayoutPicker(selection: $preferences.layout)
                    Toggle(text("settings.showToolbars"), isOn: $preferences.showsBarsOnOpen)
                } header: {
                    Text(text("settings.openingBook"))
                } footer: {
                    Text(text("ios.openingBookNote"))
                }

                Section {
                    EPUBTextControls()
                } header: {
                    Text(text("settings.epubText"))
                } footer: {
                    Text(text("settings.epubTextNote"))
                }

                Section {
                    VoicePicker(
                        title: text("settings.japaneseVoice"), isJapanese: true,
                        selection: $preferences.japaneseVoice)
                    VoicePicker(
                        title: text("settings.voice"), isJapanese: false,
                        selection: $preferences.voice)
                    Picker(text("settings.speed"), selection: $preferences.rate) {
                        ForEach(Preferences.readAloudRates, id: \.self) {
                            Text("\($0.formatted())×").tag($0)
                        }
                    }
                } header: {
                    Text(text("settings.readAloud"))
                } footer: {
                    Text(text("settings.voiceNote"))
                }

                Section(text("settings.general")) {
                    Picker(text("settings.interfaceLanguage"), selection: $preferences.language) {
                        ForEach(AppLanguage.allCases) { Text($0.name).tag($0) }
                    }
                    Picker(text("settings.sortBooks"), selection: $preferences.sort) {
                        ForEach(LibrarySort.allCases) { Text(text($0.nameKey)).tag($0) }
                    }
                }
            }
            .navigationTitle(text("ios.settings"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(text("ios.done"), systemImage: "checkmark") { dismiss() }
                }
            }
        }
        .preferredColorScheme(preferences.theme.colorScheme)
    }
}

private struct AccentPicker: View {
    @Environment(Preferences.self) private var preferences
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        LabeledContent(preferences.text("settings.accent")) {
            HStack(spacing: 6) {
                ForEach(Accent.allCases) { accent in
                    let isSelected = preferences.accent == accent
                    Button {
                        preferences.accent = accent
                    } label: {
                        Circle()
                            .fill(accent.palette(scheme).accent)
                            .frame(width: 24, height: 24)
                            .padding(3)
                            .overlay {
                                if isSelected { Circle().stroke(.primary, lineWidth: 2) }
                            }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(preferences.text(accent.nameKey))
                    .accessibilityAddTraits(isSelected ? .isSelected : [])
                }
            }
        }
    }
}

struct LayoutPicker: View {
    @Environment(Preferences.self) private var preferences
    @Binding var selection: PageLayout

    var body: some View {
        let text = preferences.text
        Picker(text("settings.pageLayout"), selection: $selection) {
            Text(text("reader.layoutSingle")).tag(PageLayout.single)
            Text(text("reader.layoutSpread")).tag(PageLayout.spread)
        }
    }
}

/// The EPUB text settings, shared by the settings and the reader's view menu.
struct EPUBTextControls: View {
    @Environment(Preferences.self) private var preferences

    var body: some View {
        @Bindable var preferences = preferences
        let text = preferences.text
        Stepper(value: $preferences.fontScale, in: Preferences.fontScales, step: 10) {
            LabeledContent(text("reader.textSize"), value: "\(preferences.fontScale)%")
        }
        Picker(text("reader.font"), selection: $preferences.font) {
            ForEach(EPUBFont.allCases) { Text(text($0.nameKey)).tag($0) }
        }
        Picker(text("reader.lineHeight"), selection: $preferences.lineHeight) {
            ForEach(Spacing.allCases) { Text(text($0.nameKey)).tag($0) }
        }
        Picker(text("reader.margins"), selection: $preferences.margin) {
            ForEach(Spacing.allCases) { Text(text($0.nameKey)).tag($0) }
        }
    }
}

private struct VoicePicker: View {
    @Environment(Preferences.self) private var preferences
    let title: String
    let isJapanese: Bool
    @Binding var selection: String

    var body: some View {
        let voices = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("ja") == isJapanese }
            .sorted { ($0.language, $0.name) < ($1.language, $1.name) }
        Picker(title, selection: $selection) {
            Text(preferences.text("settings.voiceAutomatic")).tag("")
            ForEach(voices, id: \.identifier) {
                Text(verbatim: "\($0.name) (\($0.language))").tag($0.identifier)
            }
            if !selection.isEmpty, !voices.contains(where: { $0.identifier == selection }) {
                Text(verbatim: selection).tag(selection)
            }
        }
        .pickerStyle(.navigationLink)
    }
}

private struct AppIconGallery: View {
    @Environment(Preferences.self) private var preferences
    @Environment(LibraryModel.self) private var library

    var body: some View {
        let text = preferences.text
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 24) {
                ForEach(AppIconGroup.all) { group in
                    Text(text(group.nameKey)).font(.headline)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 76), spacing: 16)], spacing: 16) {
                        ForEach(group.icons, id: \.self) { icon($0) }
                    }
                }
            }
            .padding(20)
        }
        .navigationTitle(text("icons.title"))
        .navigationBarTitleDisplayMode(.inline)
    }

    private func icon(_ name: String) -> some View {
        let isSelected = preferences.icon == name
        return Button {
            Task {
                do {
                    try await AppIconGroup.use(name)
                    preferences.icon = name
                } catch {
                    library.alert = preferences.text("error.saveAppearance")
                }
            }
        } label: {
            VStack(spacing: 6) {
                Image("Preview-\(name)")
                    .resizable()
                    .scaledToFit()
                    .clipShape(.rect(cornerRadius: 16))
                    .padding(4)
                    .overlay {
                        if isSelected {
                            RoundedRectangle(cornerRadius: 20).stroke(.tint, lineWidth: 2.5)
                        }
                    }
                Text(AppIconGroup.name(of: name, preferences.text))
                    .font(.caption2).lineLimit(2, reservesSpace: true)
                    .multilineTextAlignment(.center)
            }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
