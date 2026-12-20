package settings

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

const (
	readAloudVoiceSettingKey         = "readAloud.voice"
	readAloudJapaneseVoiceSettingKey = "readAloud.japaneseVoice"
	readAloudRateSettingKey          = "readAloud.rate"

	// MaxReadAloudVoiceLength bounds each saved voice identifier.
	MaxReadAloudVoiceLength = 512
	DefaultReadAloudRate    = 1.0
)

var ErrInvalidReadAloudSettings = errors.New("read aloud voices must be at most 512 characters and rate one of 0.8, 1, 1.25 or 1.5")

// ReadAloudRates are the speeds the settings offer.
var ReadAloudRates = []float64{0.8, 1, 1.25, 1.5}

// ReadAloudSettings picks the voices and speed for reading aloud.
// JapaneseVoice reads Japanese text and Voice reads the rest. An empty Voice matches each
// passage's language automatically, and an empty JapaneseVoice is the reader's default.
type ReadAloudSettings struct {
	Voice         string
	JapaneseVoice string
	Rate          float64
}

func (manager *Manager) GetReadAloud(ctx context.Context) (ReadAloudSettings, error) {
	result := ReadAloudSettings{Rate: DefaultReadAloudRate}
	voice, err := manager.store.Setting(ctx, readAloudVoiceSettingKey)
	if err != nil {
		return ReadAloudSettings{}, err
	}
	result.Voice = strings.TrimSpace(voice)
	japaneseVoice, err := manager.store.Setting(ctx, readAloudJapaneseVoiceSettingKey)
	if err != nil {
		return ReadAloudSettings{}, err
	}
	result.JapaneseVoice = strings.TrimSpace(japaneseVoice)
	rate, err := manager.store.Setting(ctx, readAloudRateSettingKey)
	if err != nil {
		return ReadAloudSettings{}, err
	}
	if rate = strings.TrimSpace(rate); rate != "" {
		value, err := strconv.ParseFloat(rate, 64)
		if err != nil || !slices.Contains(ReadAloudRates, value) {
			return ReadAloudSettings{}, fmt.Errorf("invalid saved read aloud rate %q", rate)
		}
		result.Rate = value
	}
	return result, nil
}

func (manager *Manager) SaveReadAloud(ctx context.Context, request ReadAloudSettings) (ReadAloudSettings, error) {
	request.Voice = strings.TrimSpace(request.Voice)
	request.JapaneseVoice = strings.TrimSpace(request.JapaneseVoice)
	if len(request.Voice) > MaxReadAloudVoiceLength || len(request.JapaneseVoice) > MaxReadAloudVoiceLength ||
		!slices.Contains(ReadAloudRates, request.Rate) {
		return ReadAloudSettings{}, ErrInvalidReadAloudSettings
	}
	if err := manager.store.SaveSetting(ctx, readAloudVoiceSettingKey, request.Voice); err != nil {
		return ReadAloudSettings{}, err
	}
	if err := manager.store.SaveSetting(ctx, readAloudJapaneseVoiceSettingKey, request.JapaneseVoice); err != nil {
		return ReadAloudSettings{}, err
	}
	if err := manager.store.SaveSetting(ctx, readAloudRateSettingKey, strconv.FormatFloat(request.Rate, 'g', -1, 64)); err != nil {
		return ReadAloudSettings{}, err
	}
	return request, nil
}
