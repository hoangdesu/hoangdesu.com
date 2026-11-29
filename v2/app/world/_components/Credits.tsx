'use client';

import { useState } from 'react';

// Attribution for the downloaded 3D models (also in public/models/CREDITS.md)
export const MODEL_CREDITS = [
  {
    what: 'Character',
    title: 'Man',
    author: 'Quaternius',
    license: 'CC0',
    href: 'https://poly.pizza/m/HMnuH5geEG',
  },
  {
    what: 'Scooters',
    title: 'Vespa',
    author: 'Jasmine Roberts',
    license: 'CC BY 3.0',
    href: 'https://poly.pizza/m/blGLclvvdEM',
  },
];

export default function Credits({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className={className}>
      <button
        type='button'
        onClick={() => setOpen((o) => !o)}
        className='underline'
      >
        3D model credits
      </button>
      {open && (
        <ul className='mt-2 space-y-1 text-left'>
          {MODEL_CREDITS.map((credit) => (
            <li key={credit.title}>
              {credit.what}:{' '}
              <a
                href={credit.href}
                target='_blank'
                rel='noreferrer'
                className='underline'
              >
                “{credit.title}”
              </a>{' '}
              by {credit.author} ({credit.license})
            </li>
          ))}
          <li>Everything else is generated in code.</li>
        </ul>
      )}
    </div>
  );
}
