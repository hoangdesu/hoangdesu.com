'use client';

// The rotating greeting, typed live: Vietnamese through Telex ("Hoangf" →
// "Hoàng") and Japanese through a romaji IME. The keys show up underneath,
// with the ones that do the magic highlighted.

import { useEffect, useState } from 'react';

import { telex } from '../../_lib/telex';

type Key = { key: string; magic: boolean };
type Frame = { text: string; pending: string; keys: Key[] };
type Phrase = { ime: string; frames: Frame[] };

const INTRO = 'Hi 👋';

function telexPhrase(keys: string): Phrase {
  const frames: Frame[] = [];
  const typed: Key[] = [];
  let text = '';
  for (const key of Array.from(keys)) {
    const next = telex(text, key);
    typed.push({ key, magic: next !== text + key });
    text = next;
    frames.push({ text, pending: '', keys: typed.slice() });
  }
  return { ime: 'V', frames };
}

// key, converted text, text still being composed (underlined, like a real IME)
const JAPANESE: [string, string, string][] = [
  ['b', '', 'b'], ['o', '', 'ぼ'], ['k', '', 'ぼk'], ['u', '', 'ぼく'], ['h', '', 'ぼくh'], ['a', '', 'ぼくは'],
  ['␣', '僕は', ''],
  ['h', '僕は', 'h'], ['o', '僕は', 'ほ'], ['a', '僕は', 'ほあ'], ['n', '僕は', 'ほあn'], ['n', '僕は', 'ほあん'],
  ['␣', '僕はホアン', ''],
  ['d', '僕はホアン', 'd'], ['e', '僕はホアン', 'で'], ['s', '僕はホアン', 'でs'], ['u', '僕はホアン', 'です'],
  ['⏎', '僕はホアンです', ''],
];

const PHRASES: Phrase[] = [
  telexPhrase('I am Hoangf'),
  telexPhrase('Tows teen Hoangf'),
  {
    ime: 'あ',
    frames: JAPANESE.map(([, text, pending], i) => ({
      text,
      pending,
      keys: JAPANESE.slice(0, i + 1).map(([key, , p]) => ({ key, magic: p === '' })),
    })),
  },
];

type State = Frame & { ime: string; typing: boolean };

export default function Headline() {
  const [state, setState] = useState<State>({ text: INTRO, pending: '', keys: [], ime: '', typing: false });

  useEffect(() => {
    let timer = 0;
    const wait = (ms: number) => new Promise<void>((done) => (timer = window.setTimeout(done, ms)));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    (async () => {
      await wait(1500);
      let shown = INTRO;
      for (let i = 0; ; i = (i + 1) % PHRASES.length) {
        const { ime, frames } = PHRASES[i];
        const last = frames[frames.length - 1];

        if (still) {
          setState({ ...last, keys: [], ime: '', typing: false });
          await wait(2500);
          continue;
        }

        // backspace whatever is there
        const chars = Array.from(shown);
        while (chars.length) {
          chars.pop();
          setState({ text: chars.join(''), pending: '', keys: [], ime: '', typing: true });
          await wait(45);
        }
        await wait(350);

        for (const frame of frames) {
          // a beat before a key that transforms the word, so the eye catches it
          const magic = frame.keys[frame.keys.length - 1].magic;
          await wait(80 + Math.random() * 70 + (magic ? 160 : 0));
          setState({ ...frame, ime, typing: true });
        }
        setState({ ...last, ime, typing: false });
        shown = last.text + last.pending;
        await wait(2600);
      }
    })();

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className='headline'>
      <h1 aria-label='Hi, I am Hoàng'>
        <span aria-hidden='true'>
          {state.text}
          {state.pending && <span className='ime-pending'>{state.pending}</span>}
          <span className={`caret${state.typing ? ' typing' : ''}`} />
        </span>
      </h1>
      {state.keys.length > 0 && (
        <p
          className='keys'
          aria-hidden='true'
          title={state.ime === 'V' ? 'Typed with Telex, the usual way to type Vietnamese' : 'Typed in romaji with a Japanese IME'}
        >
          <span className='ime'>{state.ime}</span>
          {state.keys.map(({ key, magic }, i) => (
            <span key={i} className={magic ? 'magic' : undefined}>
              {key === ' ' ? ' ' : key}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
