package main

// The last messages, every visit and a small daily tally, in one SQLite
// file. The room calls in with its lock held, so there is only ever one writer.

import (
	"database/sql"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

type Store struct {
	db *sql.DB
}

type Day struct {
	Day      string `json:"day"`
	Visits   int    `json:"visits"`
	Messages int    `json:"messages"`
	Peak     int    `json:"peak"`
	// from the visits table: different browsers, and how long a finished visit lasted
	People     int `json:"people"`
	AvgSeconds int `json:"avg_seconds"`
}

// one visit: a browser's first tab opening to its last one closing
type Visit struct {
	ID      int64  `json:"id"`
	UID     string `json:"uid"`
	Started int64  `json:"started"`
	// unset while they are still here, or if the server stopped without a goodbye
	Ended    *int64 `json:"ended"`
	Seconds  *int64 `json:"seconds"`
	Pages    string `json:"pages"`
	Found    int    `json:"found"`
	Messages int    `json:"messages"`
	Device   string `json:"device"`
	Referrer string `json:"referrer"`
}

type Count struct {
	Name string `json:"name"`
	N    int    `json:"n"`
}

func openStore(path string) (*Store, error) {
	db, err := sql.Open("sqlite", "file:"+path+
		"?_pragma=journal_mode(WAL)&_pragma=synchronous(NORMAL)&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(`
		CREATE TABLE IF NOT EXISTS messages (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			uid TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
		CREATE TABLE IF NOT EXISTS daily (
			day TEXT PRIMARY KEY,
			visits INTEGER NOT NULL DEFAULT 0, messages INTEGER NOT NULL DEFAULT 0, peak INTEGER NOT NULL DEFAULT 0);
		CREATE TABLE IF NOT EXISTS visits (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			uid TEXT NOT NULL,
			started INTEGER NOT NULL,
			ended INTEGER,
			pages TEXT NOT NULL DEFAULT '',
			found INTEGER NOT NULL DEFAULT 0,
			messages INTEGER NOT NULL DEFAULT 0,
			device TEXT NOT NULL DEFAULT '',
			referrer TEXT NOT NULL DEFAULT '');
		CREATE INDEX IF NOT EXISTS visits_started ON visits (started);
	`); err != nil {
		db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error { return s.db.Close() }

// the day in Saigon, for the daily tally
func saigonDay(t time.Time) string {
	return t.UTC().Add(7 * time.Hour).Format("2006-01-02")
}

func (s *Store) visit(at time.Time, online int) error {
	_, err := s.db.Exec(`
		INSERT INTO daily (day, visits, peak) VALUES (?, 1, ?)
		ON CONFLICT (day) DO UPDATE SET visits = visits + 1, peak = max(peak, excluded.peak)`,
		saigonDay(at), online)
	return err
}

// the day in Saigon of a time in milliseconds, in SQL
const saigonDaySQL = `strftime('%Y-%m-%d', started / 1000 + 7 * 3600, 'unixepoch')`

func (s *Store) startVisit(uid string, at time.Time) (int64, error) {
	var id int64
	err := s.db.QueryRow(`INSERT INTO visits (uid, started) VALUES (?, ?) RETURNING id`, uid, at.UnixMilli()).Scan(&id)
	return id, err
}

// writes what is known of a visit so far, and when it ended once it has
func (s *Store) saveVisit(v *visit) error {
	var ended any
	if !v.left.IsZero() {
		ended = v.left.UnixMilli()
	}
	_, err := s.db.Exec(`
		UPDATE visits SET ended = ?, pages = ?, found = ?, messages = ?, device = ?, referrer = ?
		WHERE id = ?`,
		ended, strings.Join(v.pages, ","), v.found, v.messages, v.device, v.referrer, v.id)
	return err
}

// the newest `limit` visits, newest first
func (s *Store) visits(limit int) ([]Visit, error) {
	rows, err := s.db.Query(`
		SELECT id, uid, started, ended, (ended - started) / 1000, pages, found, messages, device, referrer
		FROM visits ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Visit{}
	for rows.Next() {
		var v Visit
		if err := rows.Scan(&v.ID, &v.UID, &v.Started, &v.Ended, &v.Seconds, &v.Pages, &v.Found, &v.Messages, &v.Device, &v.Referrer); err != nil {
			return nil, err
		}
		list = append(list, v)
	}
	return list, rows.Err()
}

// visits older than `before` go: they are only worth so much, and stay pseudonymous
func (s *Store) pruneVisits(before time.Time) (int64, error) {
	res, err := s.db.Exec(`DELETE FROM visits WHERE started < ?`, before.UnixMilli())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// where visitors came from and on what, since `since`
func (s *Store) counts(column string, since time.Time) ([]Count, error) {
	// the column is one of two fixed names, never input
	rows, err := s.db.Query(`
		SELECT `+column+`, COUNT(*) FROM visits
		WHERE started >= ? AND `+column+` != ''
		GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`, since.UnixMilli())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Count{}
	for rows.Next() {
		var c Count
		if err := rows.Scan(&c.Name, &c.N); err != nil {
			return nil, err
		}
		list = append(list, c)
	}
	return list, rows.Err()
}

func (s *Store) add(uid, name, text string, at time.Time) (Message, error) {
	m := Message{UID: uid, Name: name, Text: text, At: at.UnixMilli()}
	tx, err := s.db.Begin()
	if err != nil {
		return m, err
	}
	defer tx.Rollback()
	if err := tx.QueryRow(
		`INSERT INTO messages (uid, name, text, at) VALUES (?, ?, ?, ?) RETURNING id`,
		uid, name, text, m.At,
	).Scan(&m.ID); err != nil {
		return m, err
	}
	if _, err := tx.Exec(`DELETE FROM messages WHERE id <= ?`, m.ID-keepSize); err != nil {
		return m, err
	}
	if _, err := tx.Exec(`
		INSERT INTO daily (day, messages) VALUES (?, 1)
		ON CONFLICT (day) DO UPDATE SET messages = messages + 1`, saigonDay(at)); err != nil {
		return m, err
	}
	return m, tx.Commit()
}

// the newest `limit` messages, oldest first
func (s *Store) history(limit int) ([]Message, error) {
	rows, err := s.db.Query(
		`SELECT id, uid, name, text, at FROM messages ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Message{}
	for rows.Next() {
		var m Message
		if err := rows.Scan(&m.ID, &m.UID, &m.Name, &m.Text, &m.At); err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	for i, j := 0, len(list)-1; i < j; i, j = i+1, j-1 {
		list[i], list[j] = list[j], list[i]
	}
	return list, rows.Err()
}

func (s *Store) remove(id int64) (bool, error) {
	res, err := s.db.Exec(`DELETE FROM messages WHERE id = ?`, id)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n > 0, err
}

func (s *Store) clear() error {
	_, err := s.db.Exec(`DELETE FROM messages`)
	return err
}

func (s *Store) days(limit int) ([]Day, error) {
	rows, err := s.db.Query(`
		SELECT d.day, d.visits, d.messages, d.peak, COALESCE(v.people, 0), COALESCE(v.avg, 0)
		FROM daily d LEFT JOIN (
			SELECT `+saigonDaySQL+` AS day, COUNT(DISTINCT uid) AS people,
				CAST(AVG((ended - started) / 1000.0) AS INTEGER) AS avg
			FROM visits GROUP BY 1
		) v ON v.day = d.day
		ORDER BY d.day DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Day{}
	for rows.Next() {
		var d Day
		if err := rows.Scan(&d.Day, &d.Visits, &d.Messages, &d.Peak, &d.People, &d.AvgSeconds); err != nil {
			return nil, err
		}
		list = append(list, d)
	}
	return list, rows.Err()
}
