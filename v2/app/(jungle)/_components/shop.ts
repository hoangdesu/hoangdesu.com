// The market stall at home: coins come in as you explore (and slowly by
// themselves), and buy gear that helps you explore or just looks good.
// Like a MOBA you can only buy and sell at home, six slots, and consumables
// stack. Saved between visits.

import type { Game, Shop, Slot } from './game';
import { type Point, SPAWN } from './level';
import { play } from './sound';

export const STORAGE = 'jungle-shop';
const START = 300;
// coins a second, just for being here
const INCOME = 2;
export const SLOTS = 6;
const STACK = 5;
// sold back for this much of the price
const REFUND = 0.7;
// how close to home the stall still serves you
const HOME = 14;

export const REWARDS = { discover: 150, read: 100, objective: 50, complete: 500 };

export type ItemId = 'sandals' | 'lantern' | 'beads' | 'kite' | 'coffee' | 'firework';

export type Item = {
  id: ItemId;
  icon: string;
  name: string;
  en: string;
  about: string;
  price: number;
  // used up when used, and stack in one slot
  consumable?: boolean;
  // shown on your explorer to everyone (a bit in the profile, see people.ts)
  gear?: number;
};

export const ITEMS: Item[] = [
  { id: 'sandals', icon: '🩴', name: 'Dép tổ ong', en: 'Honeycomb sandals', about: 'Walk 15% faster', price: 300 },
  { id: 'lantern', icon: '🏮', name: 'Đèn lồng', en: 'Paper lantern', about: 'See 8 m further through the fog. Everyone sees it glow', price: 350, gear: 1 },
  { id: 'beads', icon: '📿', name: 'Chuỗi hạt', en: 'Prayer beads', about: 'Skills and spells recharge 30% faster', price: 450 },
  { id: 'kite', icon: '🪁', name: 'Diều sáo', en: 'Flute kite', about: 'A kite flies over you wherever you go. Purely for show', price: 500, gear: 2 },
  { id: 'coffee', icon: '☕', name: 'Cà phê sữa đá', en: 'Iced milk coffee', about: 'Use: every skill ready again, and 40% faster for 8 s', price: 60, consumable: true },
  { id: 'firework', icon: '🎆', name: 'Pháo hoa', en: 'Fireworks', about: 'Use: fireworks over your head, for everyone to see', price: 40, consumable: true },
];

export const itemById = (id: string) => ITEMS.find((item) => item.id === id);

const owns = (shop: Shop, id: ItemId) => shop.bag.some((slot) => slot?.id === id);

export function loadShop(): Shop {
  const shop: Shop = { coins: START, bag: Array(SLOTS).fill(null), paid: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) ?? 'null');
    if (!saved) return shop;
    if (Number.isFinite(saved.coins) && saved.coins >= 0) shop.coins = saved.coins;
    if (Array.isArray(saved.paid))
      shop.paid = saved.paid.filter((id: unknown) => typeof id === 'string');
    if (Array.isArray(saved.bag))
      shop.bag = shop.bag.map((_, k) => {
        const slot = saved.bag[k];
        const item = slot && itemById(slot.id);
        if (!item || !Number.isInteger(slot.count) || slot.count < 1) return null;
        return { id: item.id, count: Math.min(slot.count, item.consumable ? STACK : 1) };
      });
  } catch {}
  return shop;
}

export function saveShop(shop: Shop) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify({ ...shop, coins: Math.floor(shop.coins) }));
  } catch {}
}

export const forgetShop = () => {
  try {
    localStorage.removeItem(STORAGE);
  } catch {}
};

export const atHome = (at: Point) => Math.hypot(at.x - SPAWN.x, at.z - SPAWN.z) < HOME;

// what your gear changes
export const has = (game: Game, id: ItemId) => owns(game.shop, id);
export const gearOf = (shop: Shop) =>
  ITEMS.reduce((bits, item) => (item.gear && owns(shop, item.id) ? bits | item.gear : bits), 0);

// per frame: the slow trickle of coins, saved now and then
let unsaved = 0;
export function tick(game: Game, dt: number) {
  game.shop.coins += INCOME * dt;
  unsaved += dt;
  if (unsaved > 10) {
    unsaved = 0;
    saveShop(game.shop);
  }
}

export function earn(game: Game, coins: number) {
  game.shop.coins += coins;
  saveShop(game.shop);
}

// paid once ever (forgetting the map doesn't pay you twice): finding a
// place, actually reading it, waking each legend
export function rewardOnce(game: Game, reward: keyof typeof REWARDS, id = '') {
  const key = `${reward}:${id}`;
  if (game.shop.paid.includes(key)) return;
  game.shop.paid.push(key);
  earn(game, REWARDS[reward]);
}

// why you can't buy it, or null if you can
export function cannotBuy(game: Game, item: Item) {
  const { shop } = game;
  if (!atHome(game.hero)) return 'Buy at home';
  if (shop.coins < item.price) return 'Not enough coins';
  if (item.consumable) {
    const slot = shop.bag.find((s) => s?.id === item.id);
    if (slot) return slot.count >= STACK ? `${STACK} at most` : null;
  } else if (owns(shop, item.id)) return 'You have it';
  return shop.bag.includes(null) ? null : 'Your bag is full';
}

export function buy(game: Game, id: ItemId) {
  const item = itemById(id);
  if (!item || cannotBuy(game, item)) {
    play('nope');
    return false;
  }
  const { shop } = game;
  shop.coins -= item.price;
  const slot = shop.bag.find((s) => s?.id === id);
  if (slot) slot.count++;
  else shop.bag[shop.bag.indexOf(null)] = { id, count: 1 };
  saveShop(shop);
  play('buy');
  return true;
}

export function sell(game: Game, index: number) {
  const { shop } = game;
  const slot = shop.bag[index];
  const item = slot && itemById(slot.id);
  if (!slot || !item || !atHome(game.hero)) {
    play('nope');
    return;
  }
  shop.coins += Math.floor(item.price * REFUND);
  if (--slot.count <= 0) shop.bag[index] = null;
  saveShop(shop);
  play('sell');
}

export const refund = (item: Item) => Math.floor(item.price * REFUND);

// use what's in a slot, if it does anything when used. `effects` does the
// rest (see skills.ts), so this file doesn't depend on it
export function consume(game: Game, index: number, effects: (id: ItemId) => void) {
  const { shop } = game;
  const slot: Slot | null = shop.bag[index];
  const item = slot && itemById(slot.id);
  if (!slot || !item?.consumable) {
    if (slot) play('nope');
    return;
  }
  effects(item.id);
  if (--slot.count <= 0) shop.bag[index] = null;
  saveShop(shop);
}
