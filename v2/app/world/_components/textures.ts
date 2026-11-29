// Procedural canvas textures: weathered walls, wood, roof tiles, stone paving.
// Generated once in the browser, so the scene needs no image downloads.

import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';

import { seeded } from './random';

type Ctx = CanvasRenderingContext2D;

function canvas(width: number, height: number, draw: (ctx: Ctx) => void) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  draw(el.getContext('2d')!);
  const texture = new CanvasTexture(el);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function blotches(
  ctx: Ctx,
  rand: () => number,
  count: number,
  w: number,
  h: number,
  color: string,
  alpha: number,
) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 10 + rand() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', String(alpha * (0.4 + rand() * 0.6))));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// Mostly-white weathering mask, tinted by the material colour
function wall() {
  const rand = seeded(11);
  return canvas(512, 512, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 512, 512);
    blotches(ctx, rand, 140, 512, 512, 'rgba(90,60,20,A)', 0.14);
    blotches(ctx, rand, 60, 512, 512, 'rgba(255,250,235,A)', 0.25);
    // rain streaks running down from the eaves
    for (let i = 0; i < 70; i++) {
      const x = rand() * 512;
      const len = 60 + rand() * 260;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(70,50,30,${0.12 + rand() * 0.15})`);
      g.addColorStop(1, 'rgba(70,50,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + rand() * 6, len);
    }
    // damp band along the bottom
    const damp = ctx.createLinearGradient(0, 512, 0, 380);
    damp.addColorStop(0, 'rgba(60,55,35,0.45)');
    damp.addColorStop(1, 'rgba(60,55,35,0)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, 380, 512, 132);
    ctx.strokeStyle = 'rgba(60,40,20,0.25)';
    for (let i = 0; i < 8; i++) {
      let x = rand() * 512;
      let y = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 6; j++) {
        x += (rand() - 0.5) * 30;
        y += rand() * 20;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

// Vertical planks with grain, also a near-white mask for tinting
function wood() {
  const rand = seeded(23);
  return canvas(256, 512, (ctx) => {
    let x = 0;
    while (x < 256) {
      const w = 28 + rand() * 26;
      const shade = 200 + rand() * 55;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, 0, w, 512);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 6; i++) {
        const gx = x + rand() * w;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        for (let y = 0; y <= 512; y += 32)
          ctx.lineTo(gx + Math.sin(y * 0.02 + i) * 2, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x + w - 2, 0, 2, 512);
      x += w;
    }
  });
}

// Weathered terracotta with tile courses and moss, 1 texture = 1 world unit
function roof() {
  const rand = seeded(5);
  return canvas(256, 256, (ctx) => {
    ctx.fillStyle = '#6a4636';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 8; col++) {
        const l = 30 + rand() * 14;
        ctx.fillStyle = `hsl(${12 + rand() * 14}, ${25 + rand() * 20}%, ${l}%)`;
        ctx.fillRect(col * 32, row * 64, 32, 64);
      }
      const shadow = ctx.createLinearGradient(
        0,
        row * 64 + 48,
        0,
        row * 64 + 64,
      );
      shadow.addColorStop(0, 'rgba(0,0,0,0)');
      shadow.addColorStop(1, 'rgba(10,5,0,0.6)');
      ctx.fillStyle = shadow;
      ctx.fillRect(0, row * 64 + 48, 256, 16);
    }
    blotches(ctx, rand, 40, 256, 256, 'rgba(70,85,50,A)', 0.55);
    blotches(ctx, rand, 30, 256, 256, 'rgba(25,20,15,A)', 0.35);
  });
}

// Staggered stone pavers, 1 texture = 4 world units
function stone() {
  const rand = seeded(9);
  return canvas(512, 512, (ctx) => {
    ctx.fillStyle = '#3a342d';
    ctx.fillRect(0, 0, 512, 512);
    const rowH = 64;
    for (let row = 0; row < 8; row++) {
      let x = row % 2 ? -48 : 0;
      while (x < 512) {
        const w = 70 + rand() * 60;
        const l = 38 + rand() * 14;
        ctx.fillStyle = `hsl(${30 + rand() * 12}, ${8 + rand() * 10}%, ${l}%)`;
        ctx.fillRect(x + 3, row * rowH + 3, w - 6, rowH - 6);
        x += w;
      }
    }
    blotches(ctx, rand, 80, 512, 512, 'rgba(20,15,10,A)', 0.25);
  });
}

// Warm shop interior seen through an open front: shelves and goods
function interior() {
  const rand = seeded(31);
  return canvas(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#5a2a12');
    g.addColorStop(0.5, '#c9772f');
    g.addColorStop(1, '#6b3618');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    for (let shelf = 0; shelf < 3; shelf++) {
      const y = 60 + shelf * 60;
      ctx.fillStyle = 'rgba(40,20,8,0.9)';
      ctx.fillRect(10, y, 236, 6);
      let x = 16;
      while (x < 236) {
        const w = 8 + rand() * 18;
        const h = 14 + rand() * 30;
        ctx.fillStyle = `hsla(${rand() * 50}, 60%, ${30 + rand() * 40}%, 0.9)`;
        ctx.fillRect(x, y - h, w, h);
        x += w + 4 + rand() * 6;
      }
    }
  });
}

// Yin-yang "door eye" (mắt cửa) above the main door
function doorEye() {
  return canvas(128, 128, (ctx) => {
    ctx.fillStyle = '#3b2314';
    ctx.beginPath();
    ctx.arc(64, 64, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c99a3c';
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d120a';
    ctx.beginPath();
    ctx.arc(64, 64, 40, -Math.PI / 2, Math.PI / 2);
    ctx.arc(64, 84, 20, Math.PI / 2, -Math.PI / 2, false);
    ctx.arc(64, 44, 20, Math.PI / 2, -Math.PI / 2, true);
    ctx.fill();
    ctx.fillStyle = '#f1e2c0';
    ctx.beginPath();
    ctx.arc(64, 64, 40, Math.PI / 2, -Math.PI / 2);
    ctx.arc(64, 44, 20, -Math.PI / 2, Math.PI / 2, false);
    ctx.arc(64, 84, 20, -Math.PI / 2, Math.PI / 2, true);
    ctx.fill();
  });
}

// Balusters of a wooden balcony railing, used as an alpha mask
function railing() {
  return canvas(256, 64, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 256, 8);
    ctx.fillRect(0, 56, 256, 8);
    for (let x = 4; x < 256; x += 21) ctx.fillRect(x, 8, 7, 48);
  });
}

export type Textures = Record<
  'wall' | 'wood' | 'roof' | 'stone' | 'interior' | 'doorEye' | 'railing',
  Texture
>;

let cache: Textures | null = null;

export function getTextures(): Textures {
  cache ??= {
    wall: wall(),
    wood: wood(),
    roof: roof(),
    stone: stone(),
    interior: interior(),
    doorEye: doorEye(),
    railing: railing(),
  };
  return cache;
}
