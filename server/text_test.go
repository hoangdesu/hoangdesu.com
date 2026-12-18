package main

import (
	"strings"
	"testing"
)

func TestClean(t *testing.T) {
	tests := []struct {
		name  string
		value any
		max   int
		want  string
	}{
		{"not a string", 42, 10, ""},
		{"plain", "xin chào", 280, "xin chào"},
		{"spaces collapse and trim", "  a \t\n b  ", 280, "a b"},
		{"unicode spaces count as spaces", "a\u00a0\u3000b", 280, "a b"},
		{"control and direction characters go", "a\u0000b\u202ec\u2066d\ufeff", 280, "a b c d"},
		{"zero-width becomes a space", "a\u200bb", 280, "a b"},
		{"decomposed Vietnamese is composed", "Vie\u0302\u0323t", 280, "Việt"},
		// x has no precomposed form, so all five marks survive NFC
		{"at most three marks in a row", "x\u0301\u0302\u0303\u0304\u0305b", 280, "x\u0301\u0302\u0303b"},
		{"cut to max characters, not bytes", strings.Repeat("ệ", 300), 280, strings.Repeat("ệ", 280)},
		{"no trailing space after the cut", "abc def", 4, "abc"},
		{"only spaces", " \u200b\n ", 280, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := clean(tt.value, tt.max); got != tt.want {
				t.Errorf("clean(%q, %d) = %q, want %q", tt.value, tt.max, got, tt.want)
			}
		})
	}
}

func TestUIDFrom(t *testing.T) {
	if got := uidFrom("abc-DEF_123"); got != "abc-DEF_123" {
		t.Errorf("kept id = %q", got)
	}
	if got := uidFrom("a<b>c\"d"); got != "abcd" {
		t.Errorf("filtered id = %q", got)
	}
	if got := uidFrom(strings.Repeat("x", 40)); len(got) != 16 {
		t.Errorf("long id cut to %d characters", len(got))
	}
	if got := uidFrom("<>"); len(got) != 8 {
		t.Errorf("fresh id = %q", got)
	}
}

func TestHostOf(t *testing.T) {
	for raw, want := range map[string]string{
		"www.LinkedIn.com": "www.linkedin.com",
		"github.com":       "github.com",
		"localhost":        "",
		"<script>.com":     "",
		"a b.com":          "",
		"":                 "",
	} {
		if got := hostOf(raw); got != want {
			t.Errorf("hostOf(%q) = %q, want %q", raw, got, want)
		}
	}
}
