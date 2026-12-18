package main

// Quán cóc: the one chat room, and the list of who is online. Every socket
// has a reader (this file's readLoop) and a writer goroutine fed by a small
// queue, so one slow phone never holds up the room: when its queue is full
// it is let go and its page reconnects.

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	historySize = 50  // sent to each new visitor
	keepSize    = 200 // kept in storage
	maxText     = 280
	maxName     = 24
	// bytes, not characters: a Vietnamese letter takes two or three
	maxFrame = 4096
	perIP    = 8 // open sockets per address; mobile carriers share addresses, so not too strict
	burst    = 5 // messages in a row before the limit kicks in
	refill   = 3 * time.Second
	// "you just said that", but only for a while: hi on two days is fine
	sameWindow   = time.Minute
	sendQueue    = 64
	pingEvery    = 30 * time.Second
	writeTimeout = 10 * time.Second
	// the people list goes out at most this often, whatever is changing
	presenceDelay = 250 * time.Millisecond
	maxPeople     = 200
	// a visit ends this long after its last tab closed, so a reload, a network
	// blip or a deploy doesn't split it in two
	visitGrace = 30 * time.Second
)

type Message struct {
	ID   int64  `json:"id"`
	UID  string `json:"uid"`
	Name string `json:"name"`
	Text string `json:"text"`
	At   int64  `json:"at"`
}

// What a visitor in the jungle shows of themselves: indexes into the lists in
// v2/app/(jungle)/_components/people.ts and shop.ts, never free text, so
// nobody can put words on someone else's screen through the list. The page
// checks the ranges again before it draws anything.
type Profile struct {
	Animal  int `json:"animal"`
	Tag     int `json:"tag"`
	Shirt   int `json:"shirt"`
	Gear    int `json:"gear"`
	Mastery int `json:"mastery"`
}

func (p *Profile) valid() bool {
	small := func(n int) bool { return n >= 0 && n < 100 }
	return small(p.Animal) && small(p.Tag) && small(p.Shirt) && small(p.Gear) && small(p.Mastery)
}

// one row of the people list: a person, however many tabs they have open
type Person struct {
	UID     string   `json:"uid"`
	Profile *Profile `json:"profile"`
	Where   string   `json:"where"`
	Since   int64    `json:"since"`
}

var (
	places  = map[string]bool{"jungle": true, "archive": true}
	devices = map[string]bool{"touch": true, "mouse": true}
)

// one person's visit, however many tabs; written to the database as it ends
type visit struct {
	id      int64
	started time.Time
	left    time.Time
	sockets int
	leaving *time.Timer
	// pages seen, in order; most places found; messages sent
	pages    []string
	found    int
	messages int
	device   string
	referrer string
}

type client struct {
	conn  *websocket.Conn
	send  chan []byte
	uid   string
	ip    string
	since time.Time
	// set by the room, before it closes `send`
	bye    websocket.StatusCode
	reason string
	// what the page says about its visitor
	profile *Profile
	where   string
	updated time.Time
	visit   *visit
}

type bucket struct {
	tokens float64
	at     time.Time
	said   string
	saidAt time.Time
}

// take one token if there is one, refilling `per` apart up to `max`
func (b *bucket) take(now time.Time, max float64, per time.Duration) bool {
	if b.at.IsZero() {
		b.tokens = max
	} else {
		b.tokens = min(max, b.tokens+float64(now.Sub(b.at))/float64(per))
	}
	b.at = now
	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

type Room struct {
	store   *Store
	origins []string

	mu      sync.Mutex
	clients map[*client]struct{}
	// per address, in memory only: a restart starts everyone with full buckets
	buckets  map[string]*bucket
	pending  *time.Timer
	shutting bool
	// sockets let in, so a shutdown can wait for their goodbyes; added to
	// under mu and never once shutting, so no Add races the Wait
	open sync.WaitGroup
	// visits under way, by uid
	visits map[string]*visit
	grace  time.Duration
}

func newRoom(store *Store, origins []string) *Room {
	return &Room{
		store:   store,
		origins: origins,
		clients: map[*client]struct{}{},
		buckets: map[string]*bucket{},
		visits:  map[string]*visit{},
		grace:   visitGrace,
	}
}

// ---------- sockets ----------

func (r *Room) serveWS(w http.ResponseWriter, req *http.Request) {
	if !strings.EqualFold(req.Header.Get("Upgrade"), "websocket") {
		http.Error(w, "expected a WebSocket", http.StatusUpgradeRequired)
		return
	}
	if !r.allowed(req) {
		http.Error(w, "origin not allowed", http.StatusForbidden)
		return
	}
	// the origin was checked just above, with the room's own rules
	conn, err := websocket.Accept(w, req, &websocket.AcceptOptions{InsecureSkipVerify: true})
	if err != nil {
		return
	}
	conn.SetReadLimit(maxFrame)
	c := &client{
		conn:  conn,
		send:  make(chan []byte, sendQueue),
		uid:   uidFrom(req.URL.Query().Get("uid")),
		ip:    clientIP(req),
		since: time.Now(),
	}
	if code, reason := r.join(c); reason != "" {
		conn.Close(code, reason)
		return
	}
	defer r.open.Done()

	// the request's own context ends with the handler; the socket outlives it
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go c.writeLoop(ctx, cancel)
	r.readLoop(ctx, c)
	r.leave(c)
}

func (r *Room) readLoop(ctx context.Context, c *client) {
	for {
		kind, data, err := c.conn.Read(ctx)
		if err != nil {
			return
		}
		if kind == websocket.MessageText {
			r.handle(c, data)
		}
	}
}

// drains the queue and pings now and then, so a phone that vanished without
// a goodbye is noticed within a minute
func (c *client) writeLoop(ctx context.Context, cancel context.CancelFunc) {
	defer cancel()
	ping := time.NewTicker(pingEvery)
	defer ping.Stop()
	for {
		select {
		case msg, open := <-c.send:
			if !open {
				c.conn.Close(c.bye, c.reason)
				return
			}
			write, done := context.WithTimeout(ctx, writeTimeout)
			err := c.conn.Write(write, websocket.MessageText, msg)
			done()
			if err != nil {
				return
			}
		case <-ping.C:
			wait, done := context.WithTimeout(ctx, writeTimeout)
			err := c.conn.Ping(wait)
			done()
			if err != nil {
				return
			}
		case <-ctx.Done():
			return
		}
	}
}

// a refusal, or "" when the socket is in
func (r *Room) join(c *client) (websocket.StatusCode, string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.shutting {
		// the page retries this one, unlike 4008
		return websocket.StatusGoingAway, "restarting"
	}
	same := 0
	for other := range r.clients {
		if other.ip == c.ip {
			same++
		}
	}
	if same >= perIP {
		slog.Info("refused", "uid", c.uid, "reason", "too many connections")
		return 4008, "too many connections"
	}
	r.clients[c] = struct{}{}
	r.open.Add(1)
	online := r.onlineLocked()
	r.arriveLocked(c, online)
	history, err := r.store.history(historySize)
	if err != nil {
		slog.Error("cannot read the history", "err", err)
		history = []Message{}
	}
	r.queueLocked(c, frame(map[string]any{
		"type": "hello", "history": history, "online": online, "people": r.peopleLocked(),
	}))
	r.presenceChangedLocked()
	slog.Info("join", "uid", c.uid, "online", online)
	return 0, ""
}

func (r *Room) leave(c *client) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.clients[c]; ok {
		r.dropLocked(c, websocket.StatusNormalClosure, "bye")
	}
	r.departLocked(c)
	r.presenceChangedLocked()
	slog.Info("leave", "uid", c.uid, "online", r.onlineLocked())
}

// takes a socket out of the room; its writer says `reason` and closes it
func (r *Room) dropLocked(c *client, code websocket.StatusCode, reason string) {
	delete(r.clients, c)
	c.bye, c.reason = code, reason
	close(c.send)
}

func (r *Room) close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.shutting = true
	for c := range r.clients {
		r.dropLocked(c, websocket.StatusGoingAway, "restarting")
	}
	// the process is going: every visit ends now
	now := time.Now()
	for uid, v := range r.visits {
		if v.left.IsZero() {
			v.left = now
		}
		r.endVisitLocked(uid, v)
	}
}

// ---------- visits ----------

// a socket came in: the start of a visit, or another tab of one under way
func (r *Room) arriveLocked(c *client, online int) {
	v := r.visits[c.uid]
	if v == nil {
		v = &visit{started: c.since}
		id, err := r.store.startVisit(c.uid, c.since)
		if err != nil {
			slog.Error("cannot record the visit", "err", err)
		}
		v.id = id
		r.visits[c.uid] = v
		if err := r.store.visit(c.since, online); err != nil {
			slog.Error("cannot count the visit", "err", err)
		}
	} else if v.leaving != nil {
		// back within the grace period: the same visit carries on
		v.leaving.Stop()
		v.leaving = nil
		v.left = time.Time{}
	}
	v.sockets++
	c.visit = v
}

// a socket went: once it was the last of the visit, the visit ends unless they come back soon
func (r *Room) departLocked(c *client) {
	v := c.visit
	if v == nil {
		return
	}
	c.visit = nil
	v.sockets--
	if v.sockets > 0 || r.visits[c.uid] != v {
		return
	}
	v.left = time.Now()
	uid := c.uid
	v.leaving = time.AfterFunc(r.grace, func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		if v.sockets == 0 && r.visits[uid] == v {
			r.endVisitLocked(uid, v)
		}
	})
}

func (r *Room) endVisitLocked(uid string, v *visit) {
	delete(r.visits, uid)
	if v.leaving != nil {
		v.leaving.Stop()
	}
	if v.id == 0 {
		return
	}
	if err := r.store.saveVisit(v); err != nil {
		slog.Error("cannot record the end of a visit", "err", err)
	}
	slog.Info("visit", "uid", uid, "seconds", int(v.left.Sub(v.started).Seconds()),
		"pages", strings.Join(v.pages, ","), "found", v.found, "messages", v.messages, "device", v.device, "referrer", v.referrer)
}

// waits until every socket has said goodbye, or ctx ends
func (r *Room) wait(ctx context.Context) {
	done := make(chan struct{})
	go func() {
		r.open.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-ctx.Done():
	}
}

// ---------- what the pages send ----------

func (r *Room) handle(c *client, data []byte) {
	// keep-alive from the page, answered the same way the Worker did
	if string(data) == "ping" {
		r.mu.Lock()
		if _, ok := r.clients[c]; ok {
			r.queueLocked(c, []byte("pong"))
		}
		r.mu.Unlock()
		return
	}
	var in struct {
		Type    string   `json:"type"`
		Name    any      `json:"name"`
		Text    any      `json:"text"`
		Profile *Profile `json:"profile"`
		Where   string   `json:"where"`
		Device  string   `json:"device"`
		From    string   `json:"from"`
	}
	if json.Unmarshal(data, &in) != nil {
		return
	}
	switch in.Type {
	case "say":
		r.say(c, clean(in.Name, maxName), clean(in.Text, maxText))
	case "me":
		r.present(c, in.Profile, in.Where, in.Device, hostOf(in.From))
	}
}

func (r *Room) say(c *client, name, text string) {
	if text == "" {
		return
	}
	if name == "" {
		name = "Khách"
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.clients[c]; !ok {
		return
	}
	now := time.Now()
	if refusal := r.limitLocked(c.ip, text, now); refusal != "" {
		r.queueLocked(c, frame(map[string]any{"type": "error", "reason": refusal}))
		slog.Info("refused", "uid", c.uid, "reason", refusal)
		return
	}
	m, err := r.store.add(c.uid, name, text, now)
	if err != nil {
		slog.Error("cannot store a message", "err", err)
		return
	}
	r.broadcastLocked(frame(map[string]any{"type": "msg", "m": m}))
	if c.visit != nil {
		c.visit.messages++
	}
	slog.Info("say", "id", m.ID, "uid", c.uid, "chars", len([]rune(text)))
}

func (r *Room) present(c *client, profile *Profile, where, device, referrer string) {
	if profile != nil && !profile.valid() {
		profile = nil
	}
	if !places[where] {
		where = ""
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.clients[c]; !ok {
		return
	}
	if v := c.visit; v != nil {
		// written as it changes (rarely: a new page, the first device), so the
		// visit log shows who is here now too
		before := fmt.Sprint(v.pages, v.found, v.device, v.referrer)
		if where != "" && !slices.Contains(v.pages, where) {
			v.pages = append(v.pages, where)
		}
		if profile != nil {
			v.found = max(v.found, profile.Mastery)
		}
		if devices[device] {
			v.device = device
		}
		// where they first came from
		if v.referrer == "" {
			v.referrer = referrer
		}
		if v.id != 0 && fmt.Sprint(v.pages, v.found, v.device, v.referrer) != before {
			if err := r.store.saveVisit(v); err != nil {
				slog.Error("cannot record the visit", "err", err)
			}
		}
	}
	// always kept: the list that goes out is what limits how often it changes
	c.profile, c.where, c.updated = profile, where, time.Now()
	r.presenceChangedLocked()
}

// token bucket per address, and no saying the same thing twice in a row
func (r *Room) limitLocked(ip, text string, now time.Time) string {
	if len(r.buckets) > 1000 {
		for key, old := range r.buckets {
			if now.Sub(old.at) > time.Minute {
				delete(r.buckets, key)
			}
		}
	}
	b := r.buckets[ip]
	if b == nil {
		b = &bucket{}
		r.buckets[ip] = b
	}
	if b.said == text && now.Sub(b.saidAt) < sameWindow {
		return "same"
	}
	if !b.take(now, burst, refill) {
		return "slow"
	}
	b.said, b.saidAt = text, now
	return ""
}

// ---------- what the room sends ----------

func frame(v any) []byte {
	data, _ := json.Marshal(v)
	return data
}

func (r *Room) queueLocked(c *client, msg []byte) {
	select {
	case c.send <- msg:
	default:
		r.dropLocked(c, websocket.StatusTryAgainLater, "too slow")
		r.presenceChangedLocked()
		slog.Info("dropped", "uid", c.uid, "reason", "too slow")
	}
}

func (r *Room) broadcastLocked(msg []byte) {
	for c := range r.clients {
		r.queueLocked(c, msg)
	}
}

// joins, leaves and profile changes come in bursts (a page opening three
// tabs, a reconnect wave after a restart): send one update for the lot
func (r *Room) presenceChangedLocked() {
	if r.pending != nil || r.shutting {
		return
	}
	r.pending = time.AfterFunc(presenceDelay, func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		r.pending = nil
		r.broadcastLocked(frame(map[string]any{"type": "online", "n": r.onlineLocked()}))
		r.broadcastLocked(frame(map[string]any{"type": "people", "list": r.peopleLocked()}))
	})
}

// people rather than tabs
func (r *Room) onlineLocked() int {
	seen := map[string]bool{}
	for c := range r.clients {
		seen[c.uid] = true
	}
	return len(seen)
}

func (r *Room) peopleLocked() []Person {
	type row struct {
		Person
		updated time.Time
	}
	byUID := map[string]*row{}
	for c := range r.clients {
		p := byUID[c.uid]
		if p == nil {
			p = &row{Person: Person{UID: c.uid, Since: c.since.UnixMilli(), Where: c.where}}
			byUID[c.uid] = p
		}
		p.Since = min(p.Since, c.since.UnixMilli())
		// the tab that spoke last says who they are; one in the jungle says where
		if c.profile != nil && !c.updated.Before(p.updated) {
			p.Profile, p.updated = c.profile, c.updated
		}
		if c.where == "jungle" || p.Where == "" {
			p.Where = c.where
		}
	}
	list := make([]Person, 0, len(byUID))
	for _, p := range byUID {
		list = append(list, p.Person)
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].Since != list[j].Since {
			return list[i].Since < list[j].Since
		}
		return list[i].UID < list[j].UID
	})
	if len(list) > maxPeople {
		list = list[:maxPeople]
	}
	return list
}

// ---------- for the admin routes ----------

func (r *Room) online() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.onlineLocked()
}

func (r *Room) stats() (any, error) {
	days, err := r.store.days(30)
	if err != nil {
		return nil, err
	}
	month := time.Now().AddDate(0, 0, -30)
	referrers, err := r.store.counts("referrer", month)
	if err != nil {
		return nil, err
	}
	devices, err := r.store.counts("device", month)
	if err != nil {
		return nil, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	return map[string]any{
		"online": r.onlineLocked(), "sockets": len(r.clients), "days": days,
		"referrers": referrers, "devices": devices,
	}, nil
}

func (r *Room) remove(id int64) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	removed, err := r.store.remove(id)
	if removed {
		r.broadcastLocked(frame(map[string]any{"type": "gone", "id": id}))
		slog.Info("admin removed a message", "id", id)
	}
	return removed, err
}

func (r *Room) clear() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if err := r.store.clear(); err != nil {
		return err
	}
	r.broadcastLocked(frame(map[string]any{"type": "clear"}))
	slog.Info("admin cleared the messages")
	return nil
}

// ---------- who is asking ----------

// The page's own origin always works (nginx passes the Host through), and so
// does any page on localhost, for development. Anything else must be listed.
func (r *Room) allowed(req *http.Request) bool {
	origin := req.Header.Get("Origin")
	if origin == "" {
		return false
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" {
		return false
	}
	if strings.EqualFold(u.Host, req.Host) {
		return true
	}
	if u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1") {
		return true
	}
	for _, o := range r.origins {
		if strings.EqualFold(o, origin) {
			return true
		}
	}
	return false
}

// The visitor's address, for the limits only (it is never stored or logged).
// Only nginx on this machine is trusted to say who it is passing along.
func clientIP(req *http.Request) string {
	host, _, err := net.SplitHostPort(req.RemoteAddr)
	if err != nil {
		host = req.RemoteAddr
	}
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		if real := strings.TrimSpace(req.Header.Get("X-Real-IP")); real != "" {
			return real
		}
	}
	return host
}
