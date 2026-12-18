package main

// The last messages and a small daily tally, in one SQLite file. The room
// calls in with its lock held, so there is only ever one writer.

import (
	"database/sql"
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
	rows, err := s.db.Query(
		`SELECT day, visits, messages, peak FROM daily ORDER BY day DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Day{}
	for rows.Next() {
		var d Day
		if err := rows.Scan(&d.Day, &d.Visits, &d.Messages, &d.Peak); err != nil {
			return nil, err
		}
		list = append(list, d)
	}
	return list, rows.Err()
}
