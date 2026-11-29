// Who's who in the jungle. Visitors are named after Vietnamese jungle
// animals; only list indexes go over the network, so nobody can put
// arbitrary text on someone else's screen.

export const ANIMALS: [string, string][] = [
  ['Khỉ', 'Monkey'],
  ['Hổ', 'Tiger'],
  ['Voọc', 'Langur'],
  ['Sao la', 'Saola'],
  ['Gấu', 'Bear'],
  ['Công', 'Peacock'],
  ['Rùa', 'Turtle'],
  ['Tê tê', 'Pangolin'],
  ['Sóc', 'Squirrel'],
  ['Báo', 'Leopard'],
  ['Cò', 'Stork'],
  ['Kỳ đà', 'Monitor'],
];

export const SHIRTS = [
  '#e63946',
  '#2a9d8f',
  '#f4a261',
  '#457b9d',
  '#8e44ad',
  '#f1c40f',
];

export type Profile = {
  animal: number;
  tag: number;
  shirt: number;
  // what changes while you play: bits for the gear you show (see shop.ts),
  // and how many places you've found, for the mastery emote
  gear?: number;
  mastery?: number;
};

export const MAX_MASTERY = 7;
const GEAR_BITS = 2;

const small = (n: unknown, max: number) =>
  n === undefined || (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max);

export const nameOf = ({ animal, tag }: Profile) =>
  `${ANIMALS[animal][0]} ${tag}`;
export const colourOf = ({ shirt }: Profile) => SHIRTS[shirt];

export function isProfile(value: unknown): value is Profile {
  if (!value || typeof value !== 'object') return false;
  const { animal, tag, shirt, gear, mastery } = value as Record<string, unknown>;
  return (
    small(gear, (1 << GEAR_BITS) - 1) &&
    small(mastery, MAX_MASTERY) &&
    Number.isInteger(animal) &&
    (animal as number) >= 0 &&
    (animal as number) < ANIMALS.length &&
    Number.isInteger(tag) &&
    (tag as number) >= 10 &&
    (tag as number) < 100 &&
    Number.isInteger(shirt) &&
    (shirt as number) >= 0 &&
    (shirt as number) < SHIRTS.length
  );
}

// the same name and shirt between visits (the shirt is shared with Hội An)
export function myProfile(): Profile {
  const random = (n: number) => Math.floor(Math.random() * n);
  let profile: Profile = {
    animal: random(ANIMALS.length),
    tag: 10 + random(90),
    shirt: random(SHIRTS.length),
  };
  try {
    const saved = JSON.parse(localStorage.getItem('jungle-me') ?? 'null');
    if (isProfile(saved)) profile = { animal: saved.animal, tag: saved.tag, shirt: saved.shirt };
    const shirt = SHIRTS.indexOf(localStorage.getItem('hoian-shirt') ?? '');
    if (shirt >= 0) profile.shirt = shirt;
    else localStorage.setItem('hoian-shirt', SHIRTS[profile.shirt]);
    localStorage.setItem('jungle-me', JSON.stringify(profile));
  } catch {}
  return profile;
}
