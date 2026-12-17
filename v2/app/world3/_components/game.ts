// Mutable game state shared between the 3D scene, the HUD and the network,
// read every frame without going through React

import type { Fog } from './fog';
import { type Point, SPAWN } from './level';

// Ctrl+1 to Ctrl+6, like a MOBA: the last one shows off your mastery (how
// much of the jungle you've explored), and the dance makes you dance
export const EMOTES = ['👋', '😜', '💃', '😂', '❤️', '🏅'];
export const EMOTE_NAMES = ['Wave', 'Taunt', 'Dance', 'Laugh', 'Love', 'Mastery'];
export const DANCE = 2;
export const MASTERY = 5;

// `recall`: channelling home; `teleport`: channelling somewhere else
export type Snapshot = { t: number; x: number; z: number; recall: boolean; teleport: boolean };

export type Remote = {
  name: string;
  shirt: string;
  snaps: Snapshot[];
  // where it is drawn right now
  x: number;
  z: number;
  emote: { index: number; t: number } | null;
};

export type Ping = { x: number; z: number; t: number; colour: string };

// visual effects everyone sees: skills, spells and the river objectives
export const FX_KINDS = [
  'flash',
  'dash',
  'shadow',
  'haste',
  'tp',
  'tpcancel',
  'turtle',
  'drum',
  'firework',
  // added last: a peer on an older version ignores it
  'swap',
] as const;
export type FxKind = (typeof FX_KINDS)[number];
export type Fx = {
  kind: FxKind;
  // where it starts and, for movement, where it ends
  x: number;
  z: number;
  x2: number;
  z2: number;
  t: number;
  colour: string;
  // 'me' or the peer it came from
  owner: string;
};

// somewhere you can teleport to: a building you found, home, or a visitor
export type Target = {
  id: string;
  name: string;
  x: number;
  z: number;
  // how big a ring to draw round it
  r: number;
  // where you land
  to: Point;
  peer?: string;
};

export type Slot = { id: string; count: number };
export type Shop = {
  coins: number;
  bag: (Slot | null)[];
  // rewards already paid out, so each comes once ('read:about', ...)
  paid: string[];
};

export type Game = {
  hero: {
    x: number;
    z: number;
    path: Point[];
    // 0..1 while channelling a recall, otherwise -1
    recall: number;
    emote: { index: number; t: number } | null;
    // the place it is walking up to, opened on arrival
    target: string | null;
    facing: number;
    // skills in progress, and buffs as the time (performance.now) they end
    dash: { from: Point; to: Point; t: number } | null;
    // `follow`: teleporting to another visitor, who may walk off meanwhile
    teleport: { to: Point; t: number; start: number; follow?: string } | null;
    // the shadow you sent out: it flies `from` -> `to`, then waits there.
    // `swap`: pressed again while it was still flying; `spent`: swapped already
    shadow: {
      from: Point;
      to: Point;
      x: number;
      z: number;
      start: number;
      swap: boolean;
      spent: boolean;
    } | null;
    haste: number;
    compass: number;
    blessed: number;
    coffee: number;
    // the compass's way to the nearest undiscovered place
    guide: Point[];
  };
  camera: {
    x: number;
    z: number;
    locked: boolean;
    zoom: number;
    // the minimap is being held: look there for now
    peek: Point | null;
    // the visible ground, for the minimap's view box
    view: Point[];
    // look this far off the target, so an open panel doesn't hide you
    shift: Point;
  };
  marker: { x: number; z: number; t: number } | null;
  // the building under the cursor
  hover: string | null;
  // the clearing you are standing in
  place: string | null;
  // the on-screen joystick on phones: a direction, length 0..1
  stick: Point | null;
  // when each skill (and each river objective) is ready again
  cooldowns: Record<string, number>;
  fx: Fx[];
  // the sections found so far, for the compass
  found: string[];
  // choosing where to teleport, and what is under the cursor if it will do
  picking: boolean;
  aim: Target | null;
  // coins and what you bought (see shop.ts)
  shop: Shop;
  // set by the HUD: open it, or open or close it
  openShop: (toggle?: boolean) => void;
  // set by the page: a toast
  notify: (text: string) => void;
  // set by the network: show an effect to everyone else
  share: (fx: Fx) => void;
  pings: Ping[];
  // the next click or tap drops a ping instead of walking
  armed: boolean;
  others: Map<string, Remote>;
  fog: Fog | null;
  // set by the hero controller
  // walk there; `mark` shows the click marker
  order: (x: number, z: number, mark?: boolean) => void;
  // walk up to a place's building and open it
  visit: (id: string) => void;
  // set by skills.ts: use a skill (towards `aim`, or where you face)
  cast: (id: string, aim?: Point | null) => void;
  // teleport there, after a channel
  travel: (to: Target) => void;
  // wake a river objective up
  awaken: (id: string) => void;
  stop: () => void;
  recall: () => void;
};

export function createGame(): Game {
  return {
    hero: {
      ...SPAWN,
      path: [],
      recall: -1,
      emote: null,
      target: null,
      facing: Math.PI,
      dash: null,
      teleport: null,
      shadow: null,
      haste: 0,
      compass: 0,
      blessed: 0,
      coffee: 0,
      guide: [],
    },
    camera: {
      ...SPAWN,
      locked: true,
      zoom: 1,
      peek: null,
      view: [],
      shift: { x: 0, z: 0 },
    },
    marker: null,
    hover: null,
    place: null,
    stick: null,
    cooldowns: {},
    fx: [],
    found: [],
    picking: false,
    aim: null,
    shop: { coins: 0, bag: [], paid: [] },
    openShop: () => {},
    notify: () => {},
    share: () => {},
    pings: [],
    armed: false,
    others: new Map(),
    fog: null,
    order: () => {},
    visit: () => {},
    cast: () => {},
    travel: () => {},
    awaken: () => {},
    stop: () => {},
    recall: () => {},
  };
}
