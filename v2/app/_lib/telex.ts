// A tiny Telex engine, the way most Vietnamese type on a QWERTY keyboard:
// "aa" → â, "ow" → ơ, "dd" → đ, and s f r x j add the five tones. The
// headline replays real keystrokes through it, so "Hoangf" turns into "Hoàng".

// each base vowel followed by its toned forms: none, sắc, huyền, hỏi, ngã, nặng
const TABLE = [
  'aáàảãạ', 'ăắằẳẵặ', 'âấầẩẫậ', 'eéèẻẽẹ', 'êếềểễệ', 'iíìỉĩị',
  'oóòỏõọ', 'ôốồổỗộ', 'ơớờởỡợ', 'uúùủũụ', 'ưứừửữự', 'yýỳỷỹỵ',
].map((row) => Array.from(row));

const TONE_KEYS = 'sfrxj';
const HATS: Record<string, string> = { a: 'â', e: 'ê', o: 'ô' };
const HORNS: Record<string, string> = { a: 'ă', o: 'ơ', u: 'ư' };
const MARKED = 'ăâêôơư';

type Letter = { base: string; tone: number; upper: boolean };

function parse(word: string): Letter[] {
  return Array.from(word).map((ch) => {
    const lower = ch.toLowerCase();
    for (const row of TABLE) {
      const tone = row.indexOf(lower);
      if (tone >= 0) return { base: row[0], tone, upper: ch !== lower };
    }
    return { base: lower, tone: 0, upper: ch !== lower };
  });
}

function render(letters: Letter[]) {
  return letters
    .map(({ base, tone, upper }) => {
      const row = TABLE.find((r) => r[0] === base);
      const ch = row ? row[tone] : base;
      return upper ? ch.toUpperCase() : ch;
    })
    .join('');
}

const isVowel = (l: Letter) => TABLE.some((row) => row[0] === l.base);

// the run of vowels in a syllable, where "qu" and "gi" count as consonants
function vowelRun(letters: Letter[]) {
  let start = letters.findIndex(isVowel);
  if (start < 0) return null;
  const prev = letters[start - 1]?.base;
  const next = letters[start + 1];
  const glide = (prev === 'q' && letters[start].base === 'u') || (prev === 'g' && letters[start].base === 'i');
  if (glide && next && isVowel(next)) start++;
  let end = start;
  while (end + 1 < letters.length && isVowel(letters[end + 1])) end++;
  return { start, end, final: end + 1 < letters.length };
}

// which vowel carries the tone mark (traditional placement, as Unikey does by default)
function toneIndex(letters: Letter[]) {
  const run = vowelRun(letters);
  if (!run) return -1;
  const { start, end, final } = run;
  for (let i = start; i <= end; i++) {
    if (letters[i].base === 'ư' && letters[i + 1]?.base === 'ơ') return i + 1;
  }
  for (let i = end; i >= start; i--) if (MARKED.includes(letters[i].base)) return i;
  const length = end - start + 1;
  if (length === 1 || final) return end;
  if (length === 3) return start + 1;
  return start;
}

function placeTone(letters: Letter[], tone: number) {
  letters.forEach((l) => (l.tone = 0));
  const i = toneIndex(letters);
  if (i >= 0) letters[i].tone = tone;
}

// type one key into the last word of `text`
export function telex(text: string, key: string): string {
  const cut = text.lastIndexOf(' ') + 1;
  const head = text.slice(0, cut);
  const letters = parse(text.slice(cut));
  const k = key.toLowerCase();
  const tone = letters.reduce((t, l) => t || l.tone, 0);
  const run = vowelRun(letters);

  if (run && TONE_KEYS.includes(k)) {
    const wanted = TONE_KEYS.indexOf(k) + 1;
    // the same tone key twice takes the mark off and types the letter, as Unikey does
    if (tone === wanted) {
      placeTone(letters, 0);
      letters.push({ base: k, tone: 0, upper: key !== k });
    } else {
      placeTone(letters, wanted);
    }
    return head + render(letters);
  }

  // z takes the tone mark off
  if (run && k === 'z' && tone) {
    placeTone(letters, 0);
    return head + render(letters);
  }

  if (run && (HATS[k] || k === 'w')) {
    let changed = false;
    if (k === 'w') {
      const u = letters.findIndex((l, i) => i >= run.start && i < run.end && l.base === 'u' && letters[i + 1].base === 'o');
      if (u >= 0) {
        letters[u].base = 'ư';
        letters[u + 1].base = 'ơ';
        changed = true;
      }
    }
    for (let i = run.end; !changed && i >= run.start; i--) {
      const swap = k === 'w' ? HORNS[letters[i].base] : letters[i].base === k ? HATS[k] : undefined;
      if (swap) {
        letters[i].base = swap;
        changed = true;
      }
    }
    if (changed) {
      placeTone(letters, tone);
      return head + render(letters);
    }
  }

  if (k === 'd' && letters.length === 1 && letters[0].base === 'd') {
    letters[0].base = 'đ';
    return head + render(letters);
  }

  if (k === ' ') return text + ' ';
  letters.push({ base: k, tone: 0, upper: key !== k });
  if (tone) placeTone(letters, tone);
  return head + render(letters);
}

