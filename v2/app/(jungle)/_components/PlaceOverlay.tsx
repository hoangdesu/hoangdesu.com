'use client';

// A place you walked up to, read like a MOBA's full-screen panels: nearly the
// whole screen on a computer and all of it on a phone, with every place you
// found down the side, so there is room for a lot more than a few lines.
// While it is open the explorer waits (see game.paused).

import { useEffect, useRef } from 'react';

import { type Section, sectionById } from '../content';
import { PLACES } from './level';

type Props = {
  section: Section;
  found: string[];
  onRead: (id: string | null) => void;
};

export default function PlaceOverlay({ section, found, onRead }: Props) {
  const place = PLACES.find((p) => p.id === section.id);
  const close = useRef<HTMLButtonElement>(null);
  const story = useRef<HTMLDivElement>(null);
  const known = PLACES.filter((p) => found.includes(p.id) || p.id === section.id);
  const at = known.findIndex((p) => p.id === section.id);
  const prev = known[at - 1];
  const next = known[at + 1];

  // a new place starts at its top, with the keyboard on the close button
  useEffect(() => {
    story.current?.scrollTo(0, 0);
    close.current?.focus({ preventScroll: true });
  }, [section.id]);

  return (
    <div
      className='fixed inset-0 z-50 flex animate-panel-in items-stretch justify-center bg-[#020b08]/80 backdrop-blur-sm sm:p-[3vh_3vw]'
      onClick={() => onRead(null)}
    >
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='place-title'
        onClick={(e) => e.stopPropagation()}
        className='relative flex w-full max-w-[1500px] flex-col overflow-hidden bg-[#0b1d17] text-[#f4ecd8] shadow-2xl sm:rounded-[2rem] sm:border sm:border-[#f2c14e]/25'
      >
        <div className='shrink-0 border-b border-[#f2c14e]/15 bg-gradient-to-br from-[#1f4a37] via-[#12301f] to-[#0b1d17] px-4 pb-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-10 sm:pb-6 sm:pt-8 [@media(max-height:480px)]:pb-3 [@media(max-height:480px)]:pt-3'>
          <div className='flex items-start gap-3 sm:gap-6'>
            <span className='grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[#f2c14e]/30 bg-black/25 text-3xl sm:h-24 sm:w-24 sm:text-6xl [@media(max-height:480px)]:h-12 [@media(max-height:480px)]:w-12 [@media(max-height:480px)]:text-3xl'>
              {place?.emoji}
            </span>
            <div className='min-w-0 flex-1'>
              <p className='text-[11px] font-normal uppercase tracking-[0.25em] text-[#f2c14e] sm:text-xs'>
                <span lang='vi'>{place?.name}</span> · {place?.en}
              </p>
              <h2 id='place-title' className='mt-1 text-2xl leading-tight sm:text-5xl [@media(max-height:480px)]:text-2xl'>
                {section.en}
              </h2>
              <p className='mt-1 text-sm font-normal text-[#b9e4c9] sm:text-base [@media(max-height:480px)]:hidden'>
                <span lang='vi'>{section.vi}</span> · {section.tagline}
              </p>
            </div>
            <button
              ref={close}
              type='button'
              onClick={() => onRead(null)}
              aria-label='Close'
              className='shrink-0 rounded-full border border-white/25 px-3 py-1.5 text-sm transition hover:bg-[#f2c14e] hover:text-[#2a1d05]'
            >
              ✕<span className='ml-1.5 hidden font-normal opacity-70 sm:inline'>Esc</span>
            </button>
          </div>
        </div>

        <div className='flex min-h-0 flex-1 flex-col lg:flex-row'>
          {/* every place, to jump between the ones you found */}
          <div
            aria-label='Places'
            className='flex shrink-0 gap-2 overflow-x-auto border-b border-white/10 px-4 py-2.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] [scrollbar-color:rgba(242,193,78,0.3)_transparent] [scrollbar-width:thin] lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-5'
          >
            {PLACES.map((p) => {
              const open = found.includes(p.id) || p.id === section.id;
              const current = p.id === section.id;
              return (
                <button
                  key={p.id}
                  type='button'
                  disabled={!open}
                  onClick={() => onRead(p.id)}
                  aria-current={current ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition lg:w-full ${current ? 'bg-[#f2c14e] text-[#2a1d05]' : open ? 'bg-white/5 hover:bg-white/10' : 'opacity-40'}`}
                >
                  <span className='text-lg'>{open ? p.emoji : '❔'}</span>
                  <span className='whitespace-nowrap'>{open ? sectionById(p.id)?.en : '???'}</span>
                </button>
              );
            })}
            <p className='mt-auto hidden pt-4 text-[11px] font-normal opacity-60 lg:block'>
              {found.length} / {PLACES.length} places found
            </p>
          </div>

          <div
            ref={story}
            className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 [scrollbar-color:rgba(242,193,78,0.3)_transparent] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-10 sm:py-8'
          >
            {section.draft && (
              <p className='mb-5 rounded-xl border border-dashed border-[#f2c14e]/50 px-4 py-2 text-xs font-normal text-[#f2c14e]'>
                Draft: this place still needs real content
              </p>
            )}

            <div className='grid gap-4 xl:grid-cols-2'>
              {section.entries.map((entry) => (
                <article key={entry.title} className='rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6'>
                  <h4 className='text-lg sm:text-xl'>{entry.title}</h4>
                  {entry.meta && <p className='mt-0.5 text-sm font-normal opacity-70'>{entry.meta}</p>}
                  {entry.points && (
                    <ul className='mt-3 list-disc space-y-1.5 pl-5 text-sm font-normal leading-relaxed opacity-90 sm:text-base'>
                      {entry.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  )}
                  {entry.links && (
                    <div className='mt-4 flex flex-wrap gap-2'>
                      {entry.links.map(({ label, href }) => (
                        <a
                          key={href}
                          href={href}
                          target='_blank'
                          rel='noreferrer'
                          className='rounded-full bg-[#2f8f5b] px-4 py-1.5 text-sm transition hover:bg-[#f2c14e] hover:text-[#2a1d05]'
                        >
                          {label}
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {(prev || next) && (
              <div className='mt-8 flex flex-wrap justify-between gap-3 text-sm'>
                {prev ? (
                  <button type='button' onClick={() => onRead(prev.id)} className='rounded-full bg-white/10 px-4 py-2 transition hover:bg-white/20'>
                    ← {prev.emoji} {sectionById(prev.id)?.en}
                  </button>
                ) : (
                  <span />
                )}
                {next && (
                  <button type='button' onClick={() => onRead(next.id)} className='rounded-full bg-white/10 px-4 py-2 transition hover:bg-white/20'>
                    {next.emoji} {sectionById(next.id)?.en} →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
