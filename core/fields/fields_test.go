// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package fields

import "testing"

func TestParseBytes(t *testing.T) {
	valid := map[string]int64{"10 TB": 10 << 40, "1.5gib": 3 << 29, "512": 512, "2 K": 2048, "1 PB": 1 << 50, "7b": 7}
	for text, want := range valid {
		if got, err := ParseBytes(text); err != nil || got != want {
			t.Errorf("ParseBytes(%q) = %d, %v, want %d", text, got, err, want)
		}
	}
	for _, text := range []string{"", "TB", "-1 GB", "10 XB", "1e3", "999999 PB"} {
		if got, err := ParseBytes(text); err == nil {
			t.Errorf("ParseBytes(%q) = %d, want an error", text, got)
		}
	}
}

func TestFormatBytes(t *testing.T) {
	for bytes, want := range map[int64]string{0: "0 B", 1023: "1023 B", 10 << 40: "10 TB", 3 << 29: "1.5 GB"} {
		if got := FormatBytes(bytes); got != want {
			t.Errorf("FormatBytes(%d) = %q, want %q", bytes, got, want)
		}
	}
}

func TestInputKeepsExactSizes(t *testing.T) {
	for bytes, want := range map[int64]string{10 << 40: "10 TB", 10<<40 + 1: "10995116277761 B", 1536 << 30: "1536 GB", 0: "0 B"} {
		text := Input([]Field{{Name: "size", Type: Bytes}}, Values{"size": bytes})["size"]
		if text != want {
			t.Errorf("Input(%d) = %q, want %q", bytes, text, want)
		}
		if back, err := ParseBytes(want); err != nil || back != bytes {
			t.Errorf("ParseBytes(%q) = %d, %v, want %d", want, back, err, bytes)
		}
	}
}
