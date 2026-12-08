// Vietnamese lunar calendar (âm lịch), the one printed on every wall calendar.
// Port of Hồ Ngọc Đức's algorithm, computed for UTC+7 so the dates match the
// Vietnamese calendar (it differs from the Chinese one in some years).

const TZ = 7;
const INT = Math.floor;
const PI = Math.PI;

function jdFromDate(dd: number, mm: number, yy: number) {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  return dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
}

function newMoon(k: number) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd1 + C1 - deltat;
}

const newMoonDay = (k: number) => INT(newMoon(k) + 0.5 + TZ / 24);

// which of the 12 sun longitude sectors (30° each) the day falls in
function sunSector(dayNumber: number) {
  const T = (dayNumber - 0.5 - TZ / 24 - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

// the day the 11th lunar month (the one holding the winter solstice) starts
function month11(yy: number) {
  const k = INT((jdFromDate(31, 12, yy) - 2415021) / 29.530588853);
  const nm = newMoonDay(k);
  return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm;
}

function leapMonthOffset(a11: number) {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = sunSector(newMoonDay(k + i));
  do {
    last = arc;
    i++;
    arc = sunSector(newMoonDay(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

export type LunarDate = {
  day: number;
  month: number;
  year: number;
  leap: boolean;
  // days until the next mùng 1 Tết
  daysToTet: number;
};

export function toLunar(dd: number, mm: number, yy: number): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  // k is a mean-lunation estimate, the true new moon can be a day off from it
  let k = INT((dayNumber - 2415021.076998695) / 29.530588853) + 1;
  while (newMoonDay(k) > dayNumber) k--;
  const monthStart = newMoonDay(k);
  let a11 = month11(yy);
  let b11 = a11;
  let year;
  if (a11 >= monthStart) {
    year = yy;
    a11 = month11(yy - 1);
  } else {
    year = yy + 1;
    b11 = month11(yy + 1);
  }
  const day = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let leap = false;
  let month = diff + 11;
  if (b11 - a11 > 365) {
    const leapDiff = leapMonthOffset(a11);
    if (diff >= leapDiff) {
      month = diff + 10;
      if (diff === leapDiff) leap = true;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;

  // this lunar year's Tết is behind us, so the next one starts year + 1
  return { day, month, year, leap, daysToTet: tetDay(year + 1) - dayNumber };
}

// day number of mùng 1 Tết of a lunar year
function tetDay(lunarYear: number) {
  const a11 = month11(lunarYear - 1);
  const b11 = month11(lunarYear);
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  // month 1 is two months after month 11, three if a leap month sits in between
  let off = 2;
  if (b11 - a11 > 365 && leapMonthOffset(a11) <= 2) off += 1;
  return newMoonDay(k + off);
}

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
// the Vietnamese zodiac has a buffalo instead of an ox and a cat instead of a rabbit
const ANIMALS = ['🐭', '🐃', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐒', '🐓', '🐕', '🐖'];
const ANIMALS_EN = ['Rat', 'Buffalo', 'Tiger', 'Cat', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];

export const yearName = (year: number) => `${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;
export const yearAnimal = (year: number) => ANIMALS[(year + 8) % 12];
export const yearAnimalEn = (year: number) => ANIMALS_EN[(year + 8) % 12];

export function dayName({ day, month, leap }: LunarDate) {
  const d = day <= 10 ? `mùng ${day}` : `${day}`;
  const m = month === 1 ? 'Giêng' : month === 12 ? 'Chạp' : `${month}`;
  return `${d} tháng ${m}${leap ? ' nhuận' : ''}`;
}

// the lunar day is the age of the moon, so it gives the phase for free
export function moonPhase(day: number) {
  if (day <= 1 || day >= 30) return '🌑';
  if (day <= 6) return '🌒';
  if (day <= 9) return '🌓';
  if (day <= 13) return '🌔';
  if (day <= 16) return '🌕';
  if (day <= 21) return '🌖';
  if (day <= 24) return '🌗';
  return '🌘';
}

export type Season = {
  id: 'tet' | 'trungthu';
  vi: string;
  en: string;
};

export function seasonOf(date: LunarDate): Season | null {
  const { day, month, leap, daysToTet } = date;
  if (leap) return null;
  if (month === 12 && day >= 23) {
    return {
      id: 'tet',
      vi: `Còn ${daysToTet} ngày nữa là Tết 🧧`,
      en: `Lunar New Year in ${daysToTet} day${daysToTet === 1 ? '' : 's'}`,
    };
  }
  if (month === 1 && day <= 10) {
    return {
      id: 'tet',
      vi: 'Chúc mừng năm mới 🧧',
      en: `Happy Lunar New Year, the year of the ${yearAnimalEn(date.year)}`,
    };
  }
  if (month === 8 && day >= 10 && day <= 16) {
    return {
      id: 'trungthu',
      vi: day < 15 ? `Còn ${15 - day} ngày nữa là Trung Thu 🥮` : 'Trung Thu vui vẻ 🥮',
      en: day < 15 ? `Mid-Autumn Festival in ${15 - day} day${15 - day === 1 ? '' : 's'}` : 'Happy Mid-Autumn Festival',
    };
  }
  return null;
}

// today's date in Vietnam, whatever the visitor's timezone
export function vietnamNow(now = Date.now()) {
  const vn = new Date(now + TZ * 3600 * 1000);
  return {
    hours: vn.getUTCHours(),
    minutes: vn.getUTCMinutes(),
    lunar: toLunar(vn.getUTCDate(), vn.getUTCMonth() + 1, vn.getUTCFullYear()),
  };
}
