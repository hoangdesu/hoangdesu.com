package main

import (
	"crypto/rand"
	"encoding/hex"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// One line of plain text: no control or direction-override characters, no
// Zalgo towers, whitespace collapsed, cut to `max` characters (code points,
// as the page counts them). Anything that isn't a string comes out empty.
func clean(value any, max int) string {
	s, ok := value.(string)
	if !ok {
		return ""
	}
	var b strings.Builder
	n := 0
	marks := 0
	gap := false // a space is owed before the next character
	for _, r := range norm.NFC.String(s) {
		if invisible(r) || unicode.IsSpace(r) {
			marks = 0
			gap = n > 0
			continue
		}
		if unicode.Is(unicode.M, r) {
			// at most three combining marks in a row
			if marks++; marks > 3 {
				continue
			}
		} else {
			marks = 0
		}
		if gap {
			if n == max {
				break
			}
			b.WriteByte(' ')
			n++
			gap = false
		}
		if n == max {
			break
		}
		b.WriteRune(r)
		n++
	}
	return strings.TrimSpace(b.String())
}

// control characters, zero-width ones, and the ones that flip text direction
func invisible(r rune) bool {
	switch {
	case r <= 0x1f, r >= 0x7f && r <= 0x9f:
		return true
	case r == 0x200b, r == 0x200e, r == 0x200f, r == 0x2060, r == 0xfeff:
		return true
	case r >= 0x2028 && r <= 0x202e, r >= 0x2066 && r <= 0x2069:
		return true
	}
	return false
}

// the site a visitor came from, as a bare host name ("www.linkedin.com"), or ""
func hostOf(raw string) string {
	host := strings.ToLower(strings.TrimSpace(raw))
	if len(host) > 64 || !strings.Contains(host, ".") {
		return ""
	}
	for _, r := range host {
		if !(r == '.' || r == '-' || r >= 'a' && r <= 'z' || r >= '0' && r <= '9') {
			return ""
		}
	}
	return host
}

// the random id a browser makes up for itself, or a fresh one
func uidFrom(raw string) string {
	var b strings.Builder
	for i, r := range raw {
		if i >= 16 {
			break
		}
		if r == '-' || r == '_' || r < unicode.MaxASCII && (unicode.IsLetter(r) || unicode.IsDigit(r)) {
			b.WriteRune(r)
		}
	}
	if b.Len() > 0 {
		return b.String()
	}
	buf := make([]byte, 4)
	_, _ = rand.Read(buf)
	return hex.EncodeToString(buf)
}
