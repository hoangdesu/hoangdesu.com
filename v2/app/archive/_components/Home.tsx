'use client';

import { useEffect, useState } from 'react';

import Chat from '../../_components/Chat';
import Lanterns from '../../_components/Lanterns';
import { useLobby } from '../../_lib/lobby';
import { type Season, seasonOf, vietnamNow } from '../../_lib/lunar';
import Headline from './Headline';
import Petals from './Petals';
import Phin from './Phin';
import VietnamNow from './VietnamNow';

const links = [
  {
    href: 'https://www.linkedin.com/in/hoangdesu/',
    text: 'LinkedIn',
  },
  {
    href: '/resume/Hoang Nguyen (Brian) CV.pdf',
    text: 'Resume',
  },
  {
    href: 'https://github.com/hoangdesu',
    text: 'Github',
  },
  {
    href: 'https://leetcode.com/u/hoangdesu/',
    text: 'LeetCode',
  },
  {
    href: 'https://www.facebook.com/Hoangdayo/',
    text: 'Facebook',
  },
  {
    href: 'mailto:hoangdesu@gmail.com',
    text: 'Email',
  },
  {
    href: 'https://www.instagram.com/hoang.desu/',
    text: 'Instagram',
  },
];

const worlds = [
  { href: '/world', icon: '🏮', name: 'Hội An', about: 'A lantern-lit street in Hội An' },
  { href: '/world2', icon: '🛵', name: 'Sài Gòn', about: 'Nguyễn Huệ at golden hour' },
  { href: '/', icon: '🌿', name: 'Rừng', about: 'A jungle to explore with other visitors' },
];

function hasWebGL() {
  try {
    // three.js dropped WebGL 1 in r163, so the worlds need WebGL 2
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

// ?season=tet or ?season=trungthu previews the festive look on any day
function currentSeason() {
  const { lunar } = vietnamNow();
  const preview = new URLSearchParams(window.location.search).get('season');
  if (preview === 'tet') return seasonOf({ ...lunar, day: 1, month: 1, leap: false });
  if (preview === 'trungthu') return seasonOf({ ...lunar, day: 15, month: 8, leap: false });
  return seasonOf(lunar);
}

export default function Home() {
  const [season, setSeason] = useState<Season | null>(null);
  const [webgl, setWebgl] = useState(true);
  const lobby = useLobby('archive');

  useEffect(() => {
    setSeason(currentSeason());
    setWebgl(hasWebGL());
    // keep the countdown right on a tab left open past midnight
    const id = window.setInterval(() => setSeason(currentSeason()), 60000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className='home'>
      <nav className='flex justify-around flex-wrap items-center'>
        {links.map(({ href, text }) =>
          href.startsWith('mailto:') ? (
            <a key={href} href={href}>
              {text}
            </a>
          ) : (
            <a key={href} href={href} target='_blank' rel='noopener noreferrer'>
              {text}
            </a>
          ),
        )}
        <Lanterns />
      </nav>

      <main>
        <Headline />

        <h3>
          I&rsquo;m a software engineer.
          <br className='block lg:hidden' /> I build things with ❤️ and <Phin />
        </h3>

        {/* plain links: a full page load keeps the 3D bundles out of this light page */}
        {webgl && (
          <p className='worlds'>
            <span className='worlds-label'>
              <span lang='vi'>Dạo một vòng</span> · take a 3D stroll
            </span>
            {worlds.map(({ href, icon, name, about }) => (
              <a key={href} href={href} title={about}>
                <span aria-hidden='true'>{icon}</span> <span lang='vi'>{name}</span>
              </a>
            ))}
          </p>
        )}

        <VietnamNow season={season} />
      </main>

      {season?.id === 'tet' && <Petals />}
      <Chat lobby={lobby} />
    </div>
  );
}
