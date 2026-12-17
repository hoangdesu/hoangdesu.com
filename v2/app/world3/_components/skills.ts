// Skills (Q W E R), spells (D F) and the two river objectives. None of it
// fights anything: they are ways to get around and find the hidden places.
// Effects go to everyone else through `game.share`.

import { VISION } from './fog';
import type { Fx, Game, Target } from './game';
import {
  OBJECTIVES,
  PLACES,
  type Point,
  REACH,
  SPAWN,
  SPOTS,
  findPath,
  nearestWalkable,
  standable,
} from './level';
import { consume, has, rewardOnce } from './shop';
import { play } from './sound';

export type SkillId = 'dash' | 'shadow' | 'haste' | 'compass' | 'flash' | 'teleport';

export type Skill = {
  id: SkillId;
  key: string;
  icon: string;
  name: string;
  en: string;
  about: string;
  // seconds
  cooldown: number;
  spell?: boolean;
};

// cooldowns are short, URF-style: there is nothing to fight, so spam away
export const SKILLS: Skill[] = [
  { id: 'dash', key: 'Q', icon: '💨', name: 'Lướt', en: 'Dash', about: 'Dash a few steps forward', cooldown: 1 },
  { id: 'shadow', key: 'W', icon: '👥', name: 'Phân thân', en: 'Shadow', about: 'Send your shadow ahead, even over a thicket: it sees for you, and pressing again within 5 s swaps you with it', cooldown: 4 },
  { id: 'haste', key: 'E', icon: '🍃', name: 'Gió', en: 'Tailwind', about: 'Walk 50% faster for 4 s', cooldown: 3 },
  { id: 'compass', key: 'R', icon: '🧭', name: 'La bàn', en: 'Compass', about: 'Show the way to the nearest hidden place', cooldown: 5 },
  { id: 'teleport', key: 'D', icon: '🌀', name: 'Dịch chuyển', en: 'Teleport', about: 'Point at home, a place you found or another visitor: after 3 s you are there', cooldown: 4, spell: true },
  { id: 'flash', key: 'F', icon: '✨', name: 'Tốc biến', en: 'Flash', about: 'Blink a short way, even over a thicket', cooldown: 2, spell: true },
];

const DASH = 6;
const DASH_TIME = 0.18;
const FLASH = 7;
// how far the shadow flies, how long that takes, and how long it stays. It
// sees as far as you do
const SHADOW = 10;
export const SHADOW_FLY = 200;
export const SHADOW_TIME = 5000;
export const SHADOW_VISION = VISION;
export const TP_TIME = 3000;
const OBJECTIVE_COOLDOWN = 10;

export const FX_TIME: Record<Fx['kind'], number> = {
  flash: 700,
  dash: 450,
  shadow: SHADOW_TIME,
  haste: 700,
  tp: TP_TIME + 700,
  tpcancel: 0,
  turtle: 4000,
  drum: 3200,
  firework: 2600,
  swap: 600,
};

const COLOURS: Record<Fx['kind'], string> = {
  flash: '#fff3a0',
  dash: '#7dffb2',
  shadow: '#7a6cff',
  haste: '#8ff0ff',
  tp: '#c58bff',
  tpcancel: '#c58bff',
  turtle: '#ffd27a',
  drum: '#ffcf70',
  firework: '#ff6b9a',
  swap: '#a99bff',
};
const FIREWORKS = ['#ff6b9a', '#ffd166', '#7dffb2', '#8ff0ff', '#c58bff', '#ff8a5c'];

export function emit(game: Game, kind: Fx['kind'], from: Point, to: Point = from) {
  const fx: Fx = {
    kind,
    x: from.x,
    z: from.z,
    x2: to.x,
    z2: to.z,
    t: performance.now(),
    colour: COLOURS[kind],
    owner: 'me',
  };
  receive(game, fx);
  game.share(fx);
}

// an effect, ours or someone else's
export function receive(game: Game, fx: Fx) {
  if (fx.kind === 'tpcancel') {
    game.fx = game.fx.filter((f) => !(f.kind === 'tp' && f.owner === fx.owner));
    return;
  }
  // one shadow each: a new one replaces the old, and a swap leaves it
  // standing where its owner was
  if (fx.kind === 'shadow')
    game.fx = game.fx.filter((f) => !(f.kind === 'shadow' && f.owner === fx.owner));
  const shadow =
    fx.kind === 'swap' && game.fx.find((f) => f.kind === 'shadow' && f.owner === fx.owner);
  if (shadow) {
    shadow.x = shadow.x2 = fx.x;
    shadow.z = shadow.z2 = fx.z;
  }
  const colour =
    fx.kind === 'firework'
      ? FIREWORKS[Math.floor(Math.random() * FIREWORKS.length)]
      : COLOURS[fx.kind];
  game.fx.push({ ...fx, colour });
  // a flood from someone else can't pile up
  if (game.fx.length > MAX_FX) game.fx.shift();
}
const MAX_FX = 40;

// where a shadow effect's shadow is: flying out, then waiting
export function shadowAt(fx: Fx, now: number) {
  const k = Math.min(1, (now - fx.t) / SHADOW_FLY);
  return { x: fx.x + (fx.x2 - fx.x) * k, z: fx.z + (fx.z2 - fx.z) * k, flying: k < 1 };
}

export const speedBoost = (game: Game, now: number) =>
  (game.hero.haste > now ? 1.5 : 1) *
  (game.hero.blessed > now ? 1.25 : 1) *
  (game.hero.coffee > now ? 1.4 : 1) *
  (has(game, 'sandals') ? 1.15 : 1);

export const visionOf = (game: Game, now: number) =>
  VISION +
  (game.hero.blessed > now ? 4 : 0) +
  (has(game, 'lantern') ? 8 : 0);

let stopChannel = () => {};

// moving, stopping or recalling cuts a teleport short
export function interrupt(game: Game) {
  const { hero } = game;
  if (!hero.teleport) return;
  hero.teleport = null;
  stopChannel();
  emit(game, 'tpcancel', hero);
}

function direction(game: Game, aim?: Point | null) {
  const { hero } = game;
  if (aim) {
    const dx = aim.x - hero.x;
    const dz = aim.z - hero.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.5) return { x: dx / d, z: dz / d };
  }
  const stick = game.stick;
  if (stick && Math.hypot(stick.x, stick.z) > 0.1) {
    const d = Math.hypot(stick.x, stick.z);
    return { x: stick.x / d, z: stick.z / d };
  }
  return { x: Math.sin(hero.facing), z: Math.cos(hero.facing) };
}

function ready(game: Game, key: string, now: number) {
  if ((game.cooldowns[key] ?? 0) <= now) return true;
  play('nope');
  return false;
}

function cool(game: Game, id: SkillId, now: number) {
  const skill = SKILLS.find((s) => s.id === id)!;
  // the turtle's blessing halves every cooldown, the beads take off 30%
  const k = (game.hero.blessed > now ? 0.5 : 1) * (has(game, 'beads') ? 0.7 : 1);
  game.cooldowns[id] = now + skill.cooldown * 1000 * k;
}

// the nearest section you haven't found, or else the nearest one at all
function nearestHidden(game: Game) {
  const { hero } = game;
  const hidden = PLACES.filter((p) => !game.found.includes(p.id));
  const pool = hidden.length
    ? hidden
    : PLACES.filter((p) => Math.hypot(hero.x - p.x, hero.z - p.z) > p.r);
  let best = pool[0];
  for (const p of pool)
    if (Math.hypot(hero.x - p.x, hero.z - p.z) < Math.hypot(hero.x - best.x, hero.z - best.z))
      best = p;
  return best;
}

export function cast(game: Game, id: SkillId, aim?: Point | null) {
  const now = performance.now();
  const { hero } = game;
  if (hero.teleport) return;
  // the shadow is out: pressing again swaps places with it, cooldown or not
  if (id === 'shadow' && hero.shadow && !hero.shadow.spent) {
    if (now - hero.shadow.start < SHADOW_FLY) hero.shadow.swap = true;
    else swap(game);
    return;
  }
  if (!ready(game, id, now)) return;
  const from = { x: hero.x, z: hero.z };
  const dir = direction(game, aim);

  switch (id) {
    case 'dash': {
      // as far as the ground stays open
      let reach = 0;
      for (let d = 0.2; d <= DASH; d += 0.2) {
        if (!standable(hero.x + dir.x * d, hero.z + dir.z * d)) break;
        reach = d;
      }
      const to = { x: hero.x + dir.x * reach, z: hero.z + dir.z * reach };
      hero.dash = { from, to, t: 0 };
      hero.path = [];
      emit(game, 'dash', from, to);
      play('dash');
      break;
    }
    case 'flash': {
      // the furthest open spot along the line, walls or not
      for (let d = FLASH; d >= 0; d -= 0.25) {
        const x = hero.x + dir.x * d;
        const z = hero.z + dir.z * d;
        if (!standable(x, z)) continue;
        hero.x = x;
        hero.z = z;
        break;
      }
      hero.path = [];
      hero.dash = null;
      emit(game, 'flash', from, hero);
      play('flash');
      break;
    }
    case 'shadow': {
      // towards the cursor, as far as it points, then back to the nearest
      // open spot: walls or not
      const far = aim ? Math.min(SHADOW, Math.hypot(aim.x - hero.x, aim.z - hero.z)) : SHADOW;
      let to = from;
      for (let d = far; d >= 0; d -= 0.25) {
        const x = hero.x + dir.x * d;
        const z = hero.z + dir.z * d;
        if (!standable(x, z)) continue;
        to = { x, z };
        break;
      }
      hero.shadow = { from, to, ...from, start: now, swap: false, spent: false };
      emit(game, 'shadow', from, to);
      play('shadow');
      break;
    }
    case 'haste':
      hero.haste = now + 4000;
      emit(game, 'haste', from);
      play('haste');
      break;
    case 'compass': {
      hero.compass = now + 10000;
      hero.guide = [];
      const place = nearestHidden(game);
      if (place) game.notify(`🧭 This way to ${game.found.includes(place.id) ? place.name : 'something hidden'}…`);
      play('compass');
      break;
    }
    case 'teleport':
      // point at where to go first, like a MOBA's teleport
      game.picking = !game.picking;
      game.aim = null;
      game.hover = null;
      game.armed = false;
      return;
  }
  hero.recall = -1;
  cool(game, id, now);
}

const HOME: Omit<Target, 'to'> = { id: 'home', name: 'Nhà · Home', x: SPAWN.x, z: SPAWN.z, r: 3 };

// what you'd teleport to by pointing there: a visitor or a building under
// the cursor, or home ground. `loose` is for the minimap, where everything
// is tiny: anything near the point will do
export function targetAt(
  game: Game,
  hit: { spot?: string | null; peer?: string | null; point?: Point | null },
  loose = false,
): Target | null {
  const other = hit.peer ? game.others.get(hit.peer) : undefined;
  if (hit.peer && other?.snaps.length)
    return { id: `peer:${hit.peer}`, name: other.name, x: other.x, z: other.z, r: 1.3, to: other, peer: hit.peer };
  if (hit.spot === 'shop') return { ...HOME, to: SPAWN };
  const place = PLACES.find((p) => p.id === hit.spot && game.found.includes(p.id));
  if (place) return toPlace(place);
  const point = hit.point;
  if (!point) return null;
  const near = (x: number, z: number) => Math.hypot(point.x - x, point.z - z);
  if (loose) {
    for (const [id, o] of game.others)
      if (o.snaps.length && near(o.x, o.z) < 4) return targetAt(game, { peer: id });
    const found = PLACES.find((p) => game.found.includes(p.id) && near(p.x, p.z) < p.r);
    if (found) return toPlace(found);
  }
  return near(SPAWN.x, SPAWN.z) < (loose ? 12 : 9) ? { ...HOME, to: SPAWN } : null;
}

// in front of the building
const toPlace = (p: (typeof PLACES)[number]): Target => ({
  id: p.id,
  name: p.name,
  x: p.x,
  z: p.z,
  r: REACH[p.id] + 0.5,
  to: nearestWalkable(p.x, p.z + REACH[p.id] + 2) ?? { x: p.x, z: p.z },
});

export function travel(game: Game, target: Target) {
  const now = performance.now();
  const { hero } = game;
  game.picking = false;
  game.aim = null;
  game.hover = null;
  if (hero.teleport || !ready(game, 'teleport', now)) return;
  const to = { x: target.to.x, z: target.to.z };
  hero.teleport = { to, t: 0, start: now, follow: target.peer };
  hero.path = [];
  hero.dash = null;
  hero.recall = -1;
  hero.target = null;
  emit(game, 'tp', hero, to);
  stopChannel = play('teleport');
}

// you go where the shadow is, and it stays where you were
function swap(game: Game) {
  const { hero } = game;
  const shadow = hero.shadow!;
  const from = { x: hero.x, z: hero.z };
  hero.x = shadow.x;
  hero.z = shadow.z;
  Object.assign(shadow, { from, to: from, ...from, swap: false, spent: true });
  hero.path = [];
  hero.dash = null;
  hero.target = null;
  hero.recall = -1;
  emit(game, 'swap', from, hero);
  play('swap');
}

// consumables from the shop, by bag slot
export const consumeSlot = (game: Game, index: number) =>
  consume(game, index, (id) => applyItem(game, id));

function applyItem(game: Game, id: string) {
  const now = performance.now();
  const { hero } = game;
  if (id === 'coffee') {
    for (const skill of SKILLS) game.cooldowns[skill.id] = 0;
    hero.coffee = now + 8000;
    emit(game, 'haste', hero);
    play('coffee');
  } else if (id === 'firework') {
    emit(game, 'firework', hero);
    play('firework');
  }
}

export function awaken(game: Game, id: string) {
  const now = performance.now();
  const spot = OBJECTIVES.find((o) => o.id === id);
  if (!spot) return;
  if ((game.cooldowns[id] ?? 0) > now) {
    const left = Math.ceil((game.cooldowns[id] - now) / 1000);
    game.notify(`${spot.emoji} ${spot.name} is resting… ${left}s`);
    play('nope');
    return;
  }
  game.cooldowns[id] = now + OBJECTIVE_COOLDOWN * 1000;
  rewardOnce(game, 'objective', id);
  emit(game, id === 'turtle' ? 'turtle' : 'drum', spot);
  if (id === 'turtle') {
    // the legend: the turtle god lends the sword Thuận Thiên to the worthy
    game.hero.blessed = now + 60000;
    for (const skill of SKILLS) game.cooldowns[skill.id] = 0;
    game.notify('⚔️ Kim Quy lends you the sword Thuận Thiên: faster, sharper eyes, half cooldowns for 60 s');
    play('gong');
  } else {
    // the drum's boom echoes off every hidden place
    game.fog?.reveal(spot.x, spot.z, 36);
    const hidden = PLACES.filter((p) => !game.found.includes(p.id));
    for (const p of hidden)
      game.pings.push({ x: p.x, z: p.z, t: now, colour: '#ffcf70' });
    game.notify(
      hidden.length
        ? `🥁 The drum's echo comes back from ${hidden.length} hidden place${hidden.length > 1 ? 's' : ''}: look at the minimap`
        : '🥁 BOOM. The whole jungle heard that.',
    );
    play('drum');
  }
}

// per frame: the shadow, dashes, teleports and the compass. True while the
// hero is busy and shouldn't follow its path.
export function step(game: Game, dt: number, now: number) {
  const { hero } = game;
  const shadow = hero.shadow;
  if (shadow && now - shadow.start > SHADOW_TIME) hero.shadow = null;
  else if (shadow) {
    const k = Math.min(1, (now - shadow.start) / SHADOW_FLY);
    shadow.x = shadow.from.x + (shadow.to.x - shadow.from.x) * k;
    shadow.z = shadow.from.z + (shadow.to.z - shadow.from.z) * k;
    // pressed again while it flew: swap as it lands
    if (k >= 1 && shadow.swap) {
      shadow.swap = false;
      if (!hero.teleport) swap(game);
    }
  }

  if (hero.compass > now) {
    // re-plan now and then, as you walk
    if (!hero.guide.length || Math.hypot(hero.guide[0].x - hero.x, hero.guide[0].z - hero.z) > 3 || Math.random() < dt * 2) {
      const place = nearestHidden(game);
      const path = place && findPath(hero, place);
      hero.guide = path ? [{ x: hero.x, z: hero.z }, ...path] : [];
    } else hero.guide[0] = { x: hero.x, z: hero.z };
  } else if (hero.guide.length) hero.guide = [];

  if (hero.dash) {
    const d = hero.dash;
    d.t = Math.min(1, d.t + dt / DASH_TIME);
    hero.x = d.from.x + (d.to.x - d.from.x) * d.t;
    hero.z = d.from.z + (d.to.z - d.from.z) * d.t;
    if (d.t >= 1) hero.dash = null;
    return true;
  }
  if (hero.teleport) {
    const tp = hero.teleport;
    // by the clock, so a slow phone doesn't channel for longer
    tp.t = (now - tp.start) / TP_TIME;
    // a visitor you're teleporting to: land next to wherever they are now
    const other = tp.follow ? game.others.get(tp.follow) : undefined;
    if (other) tp.to = nearestWalkable(other.x + 1.2, other.z + 1.2) ?? { x: other.x, z: other.z };
    if (tp.t >= 1) {
      hero.x = tp.to.x;
      hero.z = tp.to.z;
      hero.teleport = null;
      cool(game, 'teleport', now);
      play('arrive');
    }
    return true;
  }
  return false;
}

export const spotById = (id: string) => SPOTS.find((s) => s.id === id);
