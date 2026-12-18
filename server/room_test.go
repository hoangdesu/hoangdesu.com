package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

type event struct {
	Type    string    `json:"type"`
	History []Message `json:"history"`
	Online  int       `json:"online"`
	N       int       `json:"n"`
	M       Message   `json:"m"`
	ID      int64     `json:"id"`
	Reason  string    `json:"reason"`
	People  []Person  `json:"people"`
	List    []Person  `json:"list"`
}

type harness struct {
	t      *testing.T
	server *httptest.Server
	room   *Room
}

func newHarness(t *testing.T, cfg config) *harness {
	t.Helper()
	store, err := openStore(filepath.Join(t.TempDir(), "chat.db"))
	if err != nil {
		t.Fatal(err)
	}
	room := newRoom(store, cfg.origins)
	server := httptest.NewServer(routes(room, cfg))
	t.Cleanup(func() {
		room.close()
		server.Close()
		store.Close()
	})
	return &harness{t: t, server: server, room: room}
}

type visitor struct {
	t    *testing.T
	conn *websocket.Conn
}

func (h *harness) dial(uid, origin string) (*visitor, *http.Response, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	header := http.Header{}
	if origin != "" {
		header.Set("Origin", origin)
	}
	conn, resp, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(h.server.URL, "http")+"/api/ws?uid="+uid,
		&websocket.DialOptions{HTTPHeader: header})
	if err != nil {
		return nil, resp, err
	}
	v := &visitor{t: h.t, conn: conn}
	h.t.Cleanup(func() { conn.CloseNow() })
	return v, resp, nil
}

// a visitor on the site itself, with its hello already read
func (h *harness) join(uid string) (*visitor, event) {
	h.t.Helper()
	v, _, err := h.dial(uid, h.server.URL)
	if err != nil {
		h.t.Fatal(err)
	}
	hello := v.next("hello")
	return v, hello
}

func (v *visitor) send(payload any) {
	v.t.Helper()
	data, _ := json.Marshal(payload)
	if s, ok := payload.(string); ok {
		data = []byte(s)
	}
	if err := v.conn.Write(context.Background(), websocket.MessageText, data); err != nil {
		v.t.Fatal(err)
	}
}

func (v *visitor) read() (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, data, err := v.conn.Read(ctx)
	return string(data), err
}

// skips frames until one of `kind` arrives
func (v *visitor) next(kind string) event {
	v.t.Helper()
	for {
		raw, err := v.read()
		if err != nil {
			v.t.Fatalf("waiting for %q: %v", kind, err)
		}
		if raw == "pong" {
			if kind == "pong" {
				return event{Type: "pong"}
			}
			continue
		}
		var e event
		if err := json.Unmarshal([]byte(raw), &e); err != nil {
			v.t.Fatalf("not JSON: %q", raw)
		}
		if e.Type == kind {
			return e
		}
	}
}

func TestHelloAndChat(t *testing.T) {
	h := newHarness(t, config{})
	a, hello := h.join("alice")
	if hello.Online != 1 || len(hello.History) != 0 || len(hello.People) != 1 || hello.People[0].UID != "alice" {
		t.Fatalf("hello = %+v", hello)
	}
	b, _ := h.join("bob")
	if n := a.next("online").N; n != 2 {
		t.Fatalf("online after bob joined = %d", n)
	}

	a.send(map[string]any{"type": "say", "name": "  Phở\u202e 10 ", "text": "xin  chào\n"})
	for _, v := range []*visitor{a, b} {
		m := v.next("msg").M
		if m.Name != "Phở 10" || m.Text != "xin chào" || m.UID != "alice" || m.ID == 0 {
			t.Fatalf("msg = %+v", m)
		}
	}

	// a newcomer gets the history
	_, hello = h.join("carol")
	if len(hello.History) != 1 || hello.History[0].Text != "xin chào" {
		t.Fatalf("history = %+v", hello.History)
	}

	a.send("ping")
	a.next("pong")
}

func TestNamelessAndEmpty(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	a.send(map[string]any{"type": "say", "text": "   "})
	a.send(map[string]any{"type": "say", "name": 5, "text": "hi"})
	if m := a.next("msg").M; m.Name != "Khách" || m.Text != "hi" {
		t.Fatalf("msg = %+v", m)
	}
}

func TestLimits(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	a.send(map[string]any{"type": "say", "text": "one"})
	a.next("msg")
	a.send(map[string]any{"type": "say", "text": "one"})
	if r := a.next("error").Reason; r != "same" {
		t.Fatalf("repeat refused with %q", r)
	}
	for i := 2; i <= burst; i++ {
		a.send(map[string]any{"type": "say", "text": fmt.Sprint("message ", i)})
		a.next("msg")
	}
	a.send(map[string]any{"type": "say", "text": "one too many"})
	if r := a.next("error").Reason; r != "slow" {
		t.Fatalf("burst refused with %q", r)
	}
}

func TestTooManySockets(t *testing.T) {
	h := newHarness(t, config{})
	for i := range perIP {
		h.join(fmt.Sprint("tab", i))
	}
	v, _, err := h.dial("one-more", h.server.URL)
	if err != nil {
		t.Fatal(err)
	}
	_, err = v.read()
	if status := websocket.CloseStatus(err); status != 4008 {
		t.Fatalf("closed with %v (%v), want 4008", status, err)
	}
}

func TestBigFrameCloses(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	a.send(map[string]any{"type": "say", "text": strings.Repeat("x", maxFrame)})
	for {
		if _, err := a.read(); err != nil {
			if status := websocket.CloseStatus(err); status != websocket.StatusMessageTooBig {
				t.Fatalf("closed with %v (%v)", status, err)
			}
			return
		}
	}
}

func TestOrigins(t *testing.T) {
	h := newHarness(t, config{origins: []string{"https://hoangdesu.com"}})
	for _, tt := range []struct {
		origin string
		ok     bool
	}{
		{h.server.URL, true},
		{"http://localhost:2602", true},
		{"http://127.0.0.1:3000", true},
		{"https://hoangdesu.com", true},
		{"https://evil.example", false},
		{"https://hoangdesu.com.evil.example", false},
		{"", false},
	} {
		_, resp, err := h.dial("x", tt.origin)
		if tt.ok && err != nil {
			t.Errorf("%q refused: %v", tt.origin, err)
		}
		if !tt.ok && (err == nil || resp == nil || resp.StatusCode != http.StatusForbidden) {
			t.Errorf("%q let in (err %v)", tt.origin, err)
		}
	}

	resp, err := http.Get(h.server.URL + "/api/ws")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUpgradeRequired {
		t.Errorf("plain GET /api/ws = %d", resp.StatusCode)
	}
}

func TestPresence(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	b, _ := h.join("bob")
	// a second tab of bob's is still one person
	h.join("bob")

	b.send(map[string]any{"type": "me", "where": "jungle",
		"profile": map[string]int{"animal": 3, "tag": 42, "shirt": 1, "gear": 2, "mastery": 4}})
	var list []Person
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		list = a.next("people").List
		if len(list) == 2 && list[1].Profile != nil {
			break
		}
	}
	if len(list) != 2 || list[0].UID != "alice" || list[1].UID != "bob" {
		t.Fatalf("people = %+v", list)
	}
	if p := list[1].Profile; p == nil || *p != (Profile{3, 42, 1, 2, 4}) || list[1].Where != "jungle" {
		t.Fatalf("bob = %+v %+v", list[1], p)
	}

	// out of range is dropped, not trusted
	b.send(map[string]any{"type": "me", "where": "<b>", "profile": map[string]int{"animal": -1}})
	for time.Now().Before(deadline.Add(3 * time.Second)) {
		list = a.next("people").List
		if len(list) == 2 && list[1].Profile == nil {
			break
		}
	}
	if list[1].Profile != nil || list[1].Where != "" {
		t.Fatalf("bad profile kept: %+v", list[1])
	}

	b.conn.Close(websocket.StatusNormalClosure, "")
	if n := a.next("online").N; n != 2 {
		// bob's other tab is still open
		t.Fatalf("online = %d", n)
	}
}

func TestAdmin(t *testing.T) {
	h := newHarness(t, config{adminToken: "secret"})
	a, _ := h.join("alice")
	a.send(map[string]any{"type": "say", "text": "spam"})
	id := a.next("msg").M.ID

	call := func(method, path, token string) (int, string) {
		req, _ := http.NewRequest(method, h.server.URL+path, nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		return resp.StatusCode, string(body)
	}

	if code, _ := call("GET", "/api/admin/stats", ""); code != http.StatusUnauthorized {
		t.Fatalf("no token: %d", code)
	}
	if code, _ := call("GET", "/api/admin/stats", "wrong"); code != http.StatusUnauthorized {
		t.Fatalf("wrong token: %d", code)
	}
	if code, body := call("GET", "/api/admin/stats", "secret"); code != 200 || !strings.Contains(body, `"messages": 1`) {
		t.Fatalf("stats: %d %s", code, body)
	}
	if code, body := call("GET", "/api/admin/messages", "secret"); code != 200 || !strings.Contains(body, "spam") {
		t.Fatalf("messages: %d %s", code, body)
	}
	if code, body := call("DELETE", fmt.Sprint("/api/admin/messages/", id), "secret"); code != 200 || !strings.Contains(body, "true") {
		t.Fatalf("delete: %d %s", code, body)
	}
	if gone := a.next("gone"); gone.ID != id {
		t.Fatalf("gone = %+v", gone)
	}
	call("DELETE", "/api/admin/messages", "secret")
	a.next("clear")
	if code, body := call("GET", "/api/health", ""); code != 200 || !strings.Contains(body, `"online": 1`) {
		t.Fatalf("health: %d %s", code, body)
	}
	if code, _ := call("GET", "/api/nope", ""); code != http.StatusNotFound {
		t.Fatalf("unknown route: %d", code)
	}

	// no token configured: the admin routes stay shut
	off := newHarness(t, config{})
	req, _ := http.NewRequest("GET", off.server.URL+"/api/admin/stats", nil)
	req.Header.Set("Authorization", "Bearer ")
	resp, _ := http.DefaultClient.Do(req)
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("admin without a token configured: %d", resp.StatusCode)
	}
}

func TestShutdownSaysGoingAway(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	h.room.close()
	for {
		_, err := a.read()
		if err == nil {
			continue
		}
		if status := websocket.CloseStatus(err); status != websocket.StatusGoingAway {
			t.Fatalf("closed with %v (%v)", status, err)
		}
		break
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	h.room.wait(ctx)
	if ctx.Err() != nil {
		t.Fatal("sockets still open after the goodbye")
	}

	// joining while it shuts down is a restart, not "too many tabs"
	late, _, err := h.dial("late", h.server.URL)
	if err != nil {
		t.Fatal(err)
	}
	_, err = late.read()
	if status := websocket.CloseStatus(err); status != websocket.StatusGoingAway {
		t.Fatalf("late joiner closed with %v (%v)", status, err)
	}
}

func TestSameOnlyForAWhile(t *testing.T) {
	r := newRoom(nil, nil)
	now := time.Now()
	if got := r.limitLocked("ip", "hi", now); got != "" {
		t.Fatalf("first hi: %q", got)
	}
	if got := r.limitLocked("ip", "hi", now.Add(10*time.Second)); got != "same" {
		t.Fatalf("hi again at once: %q", got)
	}
	if got := r.limitLocked("ip", "hi", now.Add(sameWindow+time.Second)); got != "" {
		t.Fatalf("hi a while later: %q", got)
	}
}

func TestEveryPresenceUpdateLands(t *testing.T) {
	h := newHarness(t, config{})
	a, _ := h.join("alice")
	b, _ := h.join("bob")
	// buying several things in a row: the last one must stick
	for gear := range 4 {
		for _, m := range []int{1, 2} {
			b.send(map[string]any{"type": "me", "where": "jungle",
				"profile": map[string]int{"animal": 1, "tag": 20, "shirt": 0, "gear": gear, "mastery": m}})
		}
	}
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		list := a.next("people").List
		if len(list) == 2 && list[1].Profile != nil && *list[1].Profile == (Profile{1, 20, 0, 3, 2}) {
			return
		}
	}
	t.Fatal("the last presence update never arrived")
}

func TestStaticSite(t *testing.T) {
	dir := t.TempDir()
	for name, body := range map[string]string{
		"index.html":          "jungle",
		"archive.html":        "classic",
		"404.html":            "lost",
		"_next/static/app.js": "js",
		"world/index.html":    "nested",
	} {
		path := filepath.Join(dir, filepath.FromSlash(name))
		os.MkdirAll(filepath.Dir(path), 0o755)
		os.WriteFile(path, []byte(body), 0o644)
	}
	h := newHarness(t, config{static: dir})
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	for _, tt := range []struct {
		path, body string
		code       int
	}{
		{"/", "jungle", 200},
		{"/archive", "classic", 200},
		{"/world", "nested", 200},
		{"/_next/static/app.js", "js", 200},
		{"/nope", "lost", 404},
		{"/etc/passwd", "lost", 404},
		{"/world3", "", http.StatusMovedPermanently},
	} {
		resp, err := client.Get(h.server.URL + tt.path)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode != tt.code || (tt.body != "" && string(body) != tt.body) {
			t.Errorf("%s = %d %q", tt.path, resp.StatusCode, body)
		}
	}
	if _, err := os.Stat(filepath.Join(dir, "missing")); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("test setup")
	}
}

// polls the newest visits until `ok` holds
func (h *harness) visitsUntil(ok func([]Visit) bool) []Visit {
	h.t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for {
		list, err := h.room.store.visits(10)
		if err != nil {
			h.t.Fatal(err)
		}
		if ok(list) || time.Now().After(deadline) {
			return list
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestVisits(t *testing.T) {
	h := newHarness(t, config{adminToken: "secret"})
	h.room.grace = 100 * time.Millisecond

	// two tabs, one visit
	a, _ := h.join("alice")
	tab, _ := h.join("alice")
	a.send(map[string]any{"type": "me", "where": "jungle", "device": "touch", "from": "www.LinkedIn.com",
		"profile": map[string]int{"animal": 1, "tag": 20, "shirt": 0, "gear": 0, "mastery": 3}})
	a.send(map[string]any{"type": "say", "text": "hi"})
	a.next("msg")
	tab.send(map[string]any{"type": "me", "where": "archive", "device": "fridge", "from": "<script>"})
	tab.send("ping")
	tab.next("pong")
	// what is known is written while they are still here
	if list := h.visitsUntil(func(l []Visit) bool { return len(l) == 1 && l[0].Device != "" }); len(list) != 1 ||
		list[0].Ended != nil || list[0].Device != "touch" || !strings.Contains(list[0].Pages, "archive") {
		t.Fatalf("while here: %+v", list)
	}
	a.conn.Close(websocket.StatusNormalClosure, "")
	tab.conn.Close(websocket.StatusNormalClosure, "")

	list := h.visitsUntil(func(l []Visit) bool { return len(l) == 1 && l[0].Ended != nil })
	if len(list) != 1 || list[0].Ended == nil {
		t.Fatalf("visit never ended: %+v", list)
	}
	v := list[0]
	if v.UID != "alice" || v.Found != 3 || v.Messages != 1 || v.Device != "touch" || v.Referrer != "www.linkedin.com" ||
		!strings.Contains(v.Pages, "jungle") || !strings.Contains(v.Pages, "archive") || v.Seconds == nil || *v.Seconds < 0 {
		t.Fatalf("visit = %+v", v)
	}

	// back within the grace period: still the same visit
	b, _ := h.join("bob")
	b.conn.Close(websocket.StatusNormalClosure, "")
	time.Sleep(30 * time.Millisecond)
	again, _ := h.join("bob")
	time.Sleep(200 * time.Millisecond)
	if list := h.visitsUntil(func([]Visit) bool { return true }); len(list) != 2 || list[0].UID != "bob" || list[0].Ended != nil {
		t.Fatalf("a quick reconnect split the visit: %+v", list)
	}
	again.conn.Close(websocket.StatusNormalClosure, "")
	h.visitsUntil(func(l []Visit) bool { return l[0].Ended != nil })

	req, _ := http.NewRequest("GET", h.server.URL+"/api/admin/visits?limit=5", nil)
	req.Header.Set("Authorization", "Bearer secret")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	var got []Visit
	json.NewDecoder(resp.Body).Decode(&got)
	resp.Body.Close()
	if len(got) != 2 || got[1].UID != "alice" {
		t.Fatalf("admin visits = %+v", got)
	}

	stats, err := h.room.stats()
	if err != nil {
		t.Fatal(err)
	}
	s := stats.(map[string]any)
	days := s["days"].([]Day)
	if len(days) != 1 || days[0].Visits != 2 || days[0].People != 2 {
		t.Fatalf("days = %+v", days)
	}
	if refs := s["referrers"].([]Count); len(refs) != 1 || refs[0] != (Count{"www.linkedin.com", 1}) {
		t.Fatalf("referrers = %+v", refs)
	}
}

func TestShutdownEndsVisits(t *testing.T) {
	h := newHarness(t, config{})
	h.join("carol")
	h.room.close()
	if list := h.visitsUntil(func(l []Visit) bool { return len(l) == 1 && l[0].Ended != nil }); list[0].Ended == nil {
		t.Fatalf("open visit after shutdown: %+v", list)
	}
}

func TestPruneVisits(t *testing.T) {
	h := newHarness(t, config{})
	if _, err := h.room.store.startVisit("old", time.Now().AddDate(-2, 0, 0)); err != nil {
		t.Fatal(err)
	}
	h.join("new")
	if n, err := h.room.store.pruneVisits(time.Now().AddDate(-1, 0, 0)); err != nil || n != 1 {
		t.Fatalf("pruned %d (%v)", n, err)
	}
}
