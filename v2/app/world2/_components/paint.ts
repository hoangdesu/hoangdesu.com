// Facades painted onto canvas textures. A landmark is then a few boxes with a
// painted front instead of hundreds of window meshes, which keeps phones fast.

import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';

import { seeded } from '../../world/_components/random';

type Ctx = CanvasRenderingContext2D;

function make(width: number, height: number, draw: (ctx: Ctx) => void) {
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

function grime(ctx: Ctx, w: number, h: number, seed: number, amount = 60) {
  const rand = seeded(seed);
  for (let i = 0; i < amount; i++) {
    const x = rand() * w;
    const len = 20 + rand() * h * 0.4;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(60,45,30,${0.05 + rand() * 0.08})`);
    g.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, rand() * h * 0.6, 2 + rand() * 5, len);
  }
}

type Pane = {
  glass: string;
  frame: string;
  lit?: boolean;
  shutter?: string;
  arched?: boolean;
};

function pane(ctx: Ctx, x: number, y: number, w: number, h: number, o: Pane) {
  ctx.fillStyle = o.frame;
  ctx.beginPath();
  if (o.arched) {
    ctx.moveTo(x - 4, y + h + 4);
    ctx.lineTo(x - 4, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2 + 4, Math.PI, 0);
    ctx.lineTo(x + w + 4, y + h + 4);
  } else {
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
  }
  ctx.fill();
  ctx.fillStyle = o.lit ? '#ffcf7a' : o.glass;
  ctx.beginPath();
  if (o.arched) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(
    x + w / 2 - 1,
    y + (o.arched ? w / 2 : 0),
    2,
    h - (o.arched ? w / 2 : 0),
  );
  if (o.shutter) {
    ctx.fillStyle = o.shutter;
    ctx.fillRect(
      x - w / 2 - 2,
      y + (o.arched ? w / 3 : 0),
      w / 2 - 2,
      h - (o.arched ? w / 3 : 0),
    );
    ctx.fillRect(
      x + w + 4,
      y + (o.arched ? w / 3 : 0),
      w / 2 - 2,
      h - (o.arched ? w / 3 : 0),
    );
  }
}

function band(ctx: Ctx, y: number, h: number, color: string, w: number) {
  ctx.fillStyle = color;
  ctx.fillRect(0, y, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, y + h, w, 3);
}

// French-colonial front: two floors of arched windows between pilasters
function colonial(
  w: number,
  h: number,
  opts: {
    wall: string;
    trim: string;
    columns: number;
    seed: number;
    shutter?: string;
    glass?: string;
  },
) {
  const rand = seeded(opts.seed);
  return make(w, h, (ctx) => {
    ctx.fillStyle = opts.wall;
    ctx.fillRect(0, 0, w, h);
    const bay = w / opts.columns;
    for (let c = 0; c <= opts.columns; c++) {
      ctx.fillStyle = opts.trim;
      ctx.fillRect(c * bay - 7, 0, 14, h);
    }
    band(ctx, 0, h * 0.08, opts.trim, w);
    band(ctx, h * 0.5, h * 0.05, opts.trim, w);
    band(ctx, h * 0.93, h * 0.07, '#8a7f70', w);
    for (let c = 0; c < opts.columns; c++) {
      for (let r = 0; r < 2; r++) {
        const ww = bay * 0.42;
        const wh = h * 0.27;
        pane(ctx, c * bay + (bay - ww) / 2, h * (r ? 0.6 : 0.16), ww, wh, {
          glass: opts.glass ?? '#3f5a52',
          frame: opts.trim,
          lit: rand() > 0.6,
          shutter: opts.shutter,
          arched: true,
        });
      }
    }
    grime(ctx, w, h, opts.seed);
  });
}

function clock() {
  return make(256, 256, (ctx) => {
    ctx.fillStyle = '#f6f1e3';
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a2a2a';
    ctx.lineWidth = 8;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(
        128 + Math.sin(a) * 100 - 4,
        128 - Math.cos(a) * 100 - 10,
        8,
        20,
      );
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + 50, 128 + 20);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 - 10, 128 - 85);
    ctx.stroke();
  });
}

// Curtain-wall glass with a few lit floors, tiles vertically
function glass(seed: number, tint = '#3d6f96') {
  const rand = seeded(seed);
  return make(256, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 512);
    g.addColorStop(0, tint);
    g.addColorStop(1, '#1d2f45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        if (rand() > 0.82) {
          ctx.fillStyle = `rgba(255,${200 + rand() * 40},${140 + rand() * 60},${0.5 + rand() * 0.4})`;
          ctx.fillRect(x + 2, y + 3, 12, 10);
        }
      }
      ctx.fillStyle = 'rgba(200,220,235,0.35)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(20,30,40,0.5)';
      ctx.fillRect(x, 0, 1, 512);
    }
  });
}

function brick() {
  const rand = seeded(4);
  return make(512, 512, (ctx) => {
    ctx.fillStyle = '#8f3a28';
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 64; row++) {
      for (let col = -1; col < 17; col++) {
        const l = 34 + rand() * 12;
        ctx.fillStyle = `hsl(${8 + rand() * 8}, ${50 + rand() * 15}%, ${l}%)`;
        ctx.fillRect(col * 32 + (row % 2) * 16 + 1, row * 8 + 1, 30, 6);
      }
    }
    // tall lancet windows
    for (let i = 0; i < 4; i++) {
      pane(ctx, 48 + i * 120, 120, 40, 260, {
        glass: '#2c3550',
        frame: '#d9c9a8',
        arched: true,
        lit: i % 2 === 0,
      });
    }
  });
}

// Saigon tube houses (nhà ống): narrow, tall, balconies, shop at street level
function tubeHouse(seed: number) {
  const rand = seeded(seed);
  return make(256, 640, (ctx) => {
    ctx.fillStyle = '#f2efe8';
    ctx.fillRect(0, 0, 256, 640);
    const floors = 5;
    const fh = 640 / (floors + 0.6);
    for (let f = 0; f < floors; f++) {
      const y = 640 - (f + 1) * fh - fh * 0.1;
      if (f === 0) {
        // shopfront
        ctx.fillStyle = rand() > 0.5 ? '#ffd28a' : '#ffe9b8';
        ctx.fillRect(14, y + 18, 228, fh - 18);
        ctx.fillStyle = 'rgba(90,60,30,0.6)';
        for (let x = 22; x < 236; x += 22)
          ctx.fillRect(x, y + fh * 0.4, 14, fh * 0.5);
        ctx.fillStyle = `hsl(${rand() * 360}, 70%, 45%)`;
        ctx.fillRect(10, y, 236, 22);
        continue;
      }
      pane(ctx, 44, y + 18, 168, fh * 0.55, {
        glass: '#3e4f5c',
        frame: '#d8d2c4',
        lit: rand() > 0.55,
      });
      // balcony railing, plants and an air conditioner
      ctx.fillStyle = 'rgba(40,40,40,0.85)';
      ctx.fillRect(16, y + fh * 0.62, 224, 4);
      for (let x = 18; x < 240; x += 12)
        ctx.fillRect(x, y + fh * 0.62, 2, fh * 0.28);
      ctx.fillRect(16, y + fh * 0.88, 224, 4);
      ctx.fillStyle = '#3d7a3a';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(
          30 + rand() * 196,
          y + fh * 0.62,
          8 + rand() * 8,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      if (rand() > 0.4) {
        ctx.fillStyle = '#e9e9e4';
        ctx.fillRect(180, y + fh * 0.25, 50, 28);
        ctx.fillStyle = '#9a9a96';
        ctx.beginPath();
        ctx.arc(205, y + fh * 0.25 + 14, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    grime(ctx, 256, 640, seed, 30);
  });
}

// Light granite slabs of the walking street
function granite() {
  const rand = seeded(15);
  return make(512, 512, (ctx) => {
    ctx.fillStyle = '#b9b2a6';
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 4; col++) {
        const l = 74 + rand() * 10;
        ctx.fillStyle = `hsl(${32 + rand() * 10}, ${8 + rand() * 8}%, ${l}%)`;
        ctx.fillRect(col * 128 + (row % 2) * 64 + 2, row * 64 + 2, 124, 60);
        ctx.fillRect(
          col * 128 + (row % 2) * 64 - 512 + 2,
          row * 64 + 2,
          124,
          60,
        );
      }
    }
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '60,50,40'},0.12)`;
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
  });
}

// Cement tiles of the post office hall
function tiles() {
  return make(256, 256, (ctx) => {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#e9dcc0' : '#9a5b3c';
        ctx.fillRect(c * 64, r * 64, 64, 64);
        ctx.fillStyle = (r + c) % 2 ? '#c9a46a' : '#e9dcc0';
        ctx.beginPath();
        ctx.arc(c * 64 + 32, r * 64 + 32, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(60,40,20,0.35)';
    for (let i = 0; i <= 256; i += 64) {
      ctx.strokeRect(i, 0, 0.5, 256);
      ctx.strokeRect(0, i, 256, 0.5);
    }
  });
}

function asphalt() {
  const rand = seeded(8);
  return make(256, 256, (ctx) => {
    ctx.fillStyle = '#4a4a4e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      const l = 22 + rand() * 20;
      ctx.fillStyle = `hsla(230, 4%, ${l}%, 0.5)`;
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  });
}

export type Paint = Record<
  | 'postOffice'
  | 'cityHall'
  | 'market'
  | 'opera'
  | 'brick'
  | 'clock'
  | 'glass'
  | 'glassWarm'
  | 'asphalt'
  | 'granite'
  | 'tiles'
  | 'tube0'
  | 'tube1'
  | 'tube2',
  Texture
>;

let cache: Paint | null = null;

export function getPaint(): Paint {
  cache ??= {
    postOffice: colonial(1024, 512, {
      wall: '#e8c36a',
      trim: '#f6ecd4',
      columns: 9,
      seed: 1,
      shutter: '#3f6b55',
    }),
    cityHall: colonial(1024, 384, {
      wall: '#ecc66d',
      trim: '#fbf3df',
      columns: 12,
      seed: 2,
    }),
    market: colonial(1024, 256, {
      wall: '#efe2c4',
      trim: '#d9c49c',
      columns: 10,
      seed: 3,
      glass: '#5b4a3a',
    }),
    opera: colonial(1024, 512, {
      wall: '#f1eadb',
      trim: '#fbf8f0',
      columns: 8,
      seed: 5,
      glass: '#4a4038',
    }),
    brick: brick(),
    clock: clock(),
    glass: glass(6),
    glassWarm: glass(7, '#6a7f8f'),
    asphalt: asphalt(),
    granite: granite(),
    tiles: tiles(),
    tube0: tubeHouse(10),
    tube1: tubeHouse(11),
    tube2: tubeHouse(12),
  };
  return cache;
}
