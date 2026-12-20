import { useTranslation } from "react-i18next";
import type { PageLayout } from "../../shared/api/books";
import {
  readAloudRates,
  saveReadAloudSettings,
  type ReadAloudSettings,
} from "../../shared/api/settings";
import { readAloudStore } from "../../shared/api/settingStores";
import { chibiVoices, isJapaneseVoice } from "../../shared/lib/chibiVoices";
import { isSpeechSupported, useSpeechVoices } from "../../shared/lib/speech";
import {
  saveEpubTextSettings,
  type EpubFont,
  type EpubSpacing,
  type EpubTextSettings,
} from "./api";
import { Segmented, Select, SettingsError, SettingsRow, SettingsSection, Toggle } from "./controls";
import {
  epubTextStore,
  pageLayoutStore,
  savePageLayout,
  saveShowBars,
  showBarsStore,
} from "./settingsValues";
import { useSavedSetting } from "./useSavedSetting";

const minFontScale = 80;
const maxFontScale = 200;
const fontScaleStep = 10;

type VoiceOption = { value: string; label: string };

function systemVoiceOption(voice: SpeechSynthesisVoice): VoiceOption {
  return { value: voice.voiceURI, label: `${voice.name} (${voice.lang})` };
}

/** Keeps a saved voice that this Mac no longer has in the list, so the choice is not lost silently. */
function keepSavedVoice(saved: string, options: VoiceOption[]): VoiceOption[] {
  if (saved && !options.some((option) => option.value === saved)) {
    return [...options, { value: saved, label: saved }];
  }
  return options;
}

export function ReadingPanel() {
  const { t } = useTranslation();
  const layout = useSavedSetting<PageLayout>({
    store: pageLayoutStore,
    save: savePageLayout,
    loadError: "error.loadReading",
    saveError: "error.saveReading",
  });
  const bars = useSavedSetting({
    store: showBarsStore,
    save: saveShowBars,
    loadError: "error.loadReading",
    saveError: "error.saveReading",
  });
  const text = useSavedSetting<EpubTextSettings>({
    store: epubTextStore,
    save: saveEpubTextSettings,
    loadError: "error.loadReading",
    saveError: "error.saveReading",
  });
  const readAloud = useSavedSetting<ReadAloudSettings>({
    store: readAloudStore,
    save: saveReadAloudSettings,
    loadError: "error.loadReading",
    saveError: "error.saveReading",
  });
  const voices = useSpeechVoices(isSpeechSupported());

  const changeText = (changes: Partial<EpubTextSettings>) =>
    void text.change({ ...text.value, ...changes });
  const fontScale = text.value.epubFontScale;

  const fontOptions: Array<{ value: EpubFont; label: string }> = [
    { value: "original", label: t("reader.fontOriginal") },
    { value: "serif", label: t("reader.fontSerif") },
    { value: "sans", label: t("reader.fontSans") },
  ];
  const spacingOptions: Array<{ value: EpubSpacing; label: string }> = [
    { value: "narrow", label: t("reader.spacingNarrow") },
    { value: "normal", label: t("reader.spacingNormal") },
    { value: "wide", label: t("reader.spacingWide") },
  ];
  const japaneseVoice = readAloud.value.japaneseVoice || chibiVoices[0].id;
  const japaneseVoiceOptions = keepSavedVoice(japaneseVoice, [
    ...chibiVoices.map((voice) => ({
      value: voice.id,
      label: t("settings.voiceGlint", { name: voice.name }),
    })),
    ...voices.filter((voice) => isJapaneseVoice(voice)).map((voice) => systemVoiceOption(voice)),
  ]);
  const voiceOptions = keepSavedVoice(readAloud.value.voice, [
    { value: "", label: t("settings.voiceAutomatic") },
    ...voices.filter((voice) => !isJapaneseVoice(voice)).map((voice) => systemVoiceOption(voice)),
  ]);

  return (
    <>
      <SettingsSection title={t("settings.openingBook")} note={t("settings.openingBookNote")}>
        <SettingsRow label={t("settings.pageLayout")}>
          <Segmented
            label={t("settings.pageLayout")}
            value={layout.value}
            disabled={layout.busy}
            options={[
              { value: "single", label: t("settings.layoutSingle") },
              { value: "spread", label: t("settings.layoutSpread") },
            ]}
            onChange={(next) => void layout.change(next)}
          />
        </SettingsRow>
        <SettingsRow label={t("settings.showToolbars")}>
          <Toggle
            label={t("settings.showToolbars")}
            checked={bars.value}
            disabled={bars.busy}
            onChange={(next) => void bars.change(next)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={layout.error || bars.error} />

      <SettingsSection title={t("settings.epubText")} note={t("settings.epubTextNote")}>
        <SettingsRow label={t("reader.font")}>
          <Select
            label={t("reader.font")}
            value={text.value.epubFont}
            disabled={text.busy}
            options={fontOptions}
            onChange={(epubFont) => changeText({ epubFont })}
          />
        </SettingsRow>
        <SettingsRow label={t("reader.textSize")}>
          <div className="settings-stepper" role="group" aria-label={t("reader.textSize")}>
            <button
              type="button"
              aria-label={t("reader.smallerText")}
              disabled={text.busy || fontScale <= minFontScale}
              onClick={() => changeText({ epubFontScale: fontScale - fontScaleStep })}
            >
              A
            </button>
            <output>{fontScale}%</output>
            <button
              type="button"
              className="is-large"
              aria-label={t("reader.largerText")}
              disabled={text.busy || fontScale >= maxFontScale}
              onClick={() => changeText({ epubFontScale: fontScale + fontScaleStep })}
            >
              A
            </button>
          </div>
        </SettingsRow>
        <SettingsRow label={t("reader.lineHeight")}>
          <Segmented
            label={t("reader.lineHeight")}
            value={text.value.epubLineHeight}
            disabled={text.busy}
            options={spacingOptions}
            onChange={(epubLineHeight) => changeText({ epubLineHeight })}
          />
        </SettingsRow>
        <SettingsRow label={t("reader.margins")}>
          <Segmented
            label={t("reader.margins")}
            value={text.value.epubMargin}
            disabled={text.busy}
            options={spacingOptions}
            onChange={(epubMargin) => changeText({ epubMargin })}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={text.error} />

      <SettingsSection title={t("settings.readAloud")} note={t("settings.voiceNote")}>
        <SettingsRow label={t("settings.japaneseVoice")}>
          <Select
            label={t("settings.japaneseVoice")}
            value={japaneseVoice}
            disabled={readAloud.busy}
            options={japaneseVoiceOptions}
            onChange={(next) => void readAloud.change({ ...readAloud.value, japaneseVoice: next })}
          />
        </SettingsRow>
        <SettingsRow label={t("settings.voice")}>
          <Select
            label={t("settings.voice")}
            value={readAloud.value.voice}
            disabled={readAloud.busy}
            options={voiceOptions}
            onChange={(voice) => void readAloud.change({ ...readAloud.value, voice })}
          />
        </SettingsRow>
        <SettingsRow label={t("settings.speed")}>
          <Segmented
            label={t("settings.speed")}
            value={String(readAloud.value.rate)}
            disabled={readAloud.busy}
            options={readAloudRates.map((rate) => ({ value: String(rate), label: `${rate}×` }))}
            onChange={(rate) => void readAloud.change({ ...readAloud.value, rate: Number(rate) })}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={readAloud.error} />
    </>
  );
}
