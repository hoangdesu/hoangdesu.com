'use client';

import type { Section } from '../content';

export default function Panel({
  section,
  onClose,
}: {
  section: Section;
  onClose: () => void;
}) {
  return (
    <aside
      key={section.id}
      className='fixed inset-x-0 bottom-0 z-40 max-h-[58vh] animate-panel-in overflow-y-auto rounded-t-3xl border border-white/10 bg-[#140f2b]/85 p-6 text-[#fff6e0] shadow-2xl backdrop-blur-md md:inset-y-4 md:left-auto md:right-4 md:max-h-none md:w-[420px] md:rounded-3xl md:p-8'
    >
      <div className='flex items-start justify-between gap-4'>
        <div>
          <p className='text-xs font-normal uppercase tracking-[0.25em] text-[#ffc93c]'>
            {section.en}
          </p>
          <h2 className='mt-1 text-3xl'>{section.vi}</h2>
          <p className='mt-2 text-sm font-normal text-pink-200'>
            {section.tagline}
          </p>
        </div>
        <button
          type='button'
          onClick={onClose}
          aria-label='Close'
          className='rounded-full border border-white/20 px-3 py-1 text-sm transition hover:bg-[#ffc] hover:text-[#383131]'
        >
          Esc
        </button>
      </div>

      {section.draft && (
        <p className='mt-5 rounded-xl border border-dashed border-[#ffc93c]/50 px-4 py-2 text-xs font-normal text-[#ffc93c]'>
          Draft: this house still needs real content
        </p>
      )}

      <div className='mt-6 space-y-6'>
        {section.entries.map((entry) => (
          <section key={entry.title}>
            <h4 className='text-lg'>{entry.title}</h4>
            {entry.meta && (
              <p className='text-sm font-normal opacity-70'>{entry.meta}</p>
            )}
            {entry.points && (
              <ul className='mt-2 list-disc space-y-1 pl-5 text-sm font-normal leading-relaxed opacity-90'>
                {entry.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            )}
            {entry.links && (
              <div className='mt-3 flex flex-wrap gap-2'>
                {entry.links.map(({ label, href }) => (
                  <a
                    key={href}
                    href={href}
                    target='_blank'
                    rel='noreferrer'
                    className='rounded-full bg-[#950226] px-4 py-1.5 text-sm transition hover:bg-[#ffc] hover:text-[#383131]'
                  >
                    {label}
                  </a>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </aside>
  );
}
