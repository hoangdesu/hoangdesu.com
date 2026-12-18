'use client';

// What time it is back home, and the date on the lunar calendar.

import { useEffect, useState } from 'react';

import {
  type Season,
  dayName,
  moonPhase,
  vietnamNow,
  yearAnimal,
  yearAnimalEn,
  yearName,
} from '../../_lib/lunar';

const pad = (n: number) => `${n}`.padStart(2, '0');

export default function VietnamNow({ season }: { season: Season | null }) {
  const [now, setNow] = useState<ReturnType<typeof vietnamNow> | null>(null);

  useEffect(() => {
    const tick = () => setNow(vietnamNow());
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, []);

  // rendered after mount only: a static build would otherwise bake in its build date
  if (!now) return null;
  const { hours, minutes, lunar } = now;

  return (
    <footer className='vn-now' lang='vi'>
      {season && (
        <p className={`season season-${season.id}`} title={season.en}>
          {season.vi}
        </p>
      )}
      <p>
        <span title='Local time in Saigon'>
          {pad(hours)}:{pad(minutes)} ở Sài Gòn
        </span>
        <span className='dot'>·</span>
        <span title={`Lunar calendar: day ${lunar.day} of month ${lunar.month}${lunar.leap ? ' (leap month)' : ''}`}>
          {moonPhase(lunar.day)} {dayName(lunar)} âm lịch
        </span>
        <span className='dot'>·</span>
        <span title={`The year of the ${yearAnimalEn(lunar.year)}`}>
          năm {yearName(lunar.year)} {yearAnimal(lunar.year)}
        </span>
      </p>
    </footer>
  );
}
