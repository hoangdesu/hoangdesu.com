'use client';

// Your explorer and the MOBA-style controls: right-click to walk there along
// a path, hold to keep walking, click a building to walk up to it and read
// it, a top-down camera that follows you or roams free, recall home, pings
// and emotes, and teleport by pointing at where to go. On phones you steer
// with the joystick (see Touch.tsx) and tap buildings instead.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  type DirectionalLight,
  MathUtils,
  Object3D,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';

import { Character, type CharacterHandle } from './Character';
import { MAX_VISION, VISION, createFog, fogUniforms } from './fog';
import { EMOTES, type Game } from './game';
import {
  HALF,
  PLACES,
  REACH,
  SPAWN,
  SPOTS,
  WATER,
  findPath,
  groundAt,
  groundHeight,
  placeAt,
  spotAt,
  standable,
  walkable,
} from './level';
import {
  SHADOW_VISION,
  SKILLS,
  type SkillId,
  awaken,
  cast,
  consumeSlot,
  interrupt,
  speedBoost,
  step,
  targetAt,
  travel,
  visionOf,
} from './skills';
import { SLOTS, tick } from './shop';
import { hear, play } from './sound';

const SPEED = 7.5;
// metres between footsteps
const STRIDE = 1.7;
// taps shorter and stiller than this are taps, not drags
const TAP_TIME = 300;
const TAP_SLOP = 12;
const RECALL_TIME = 3.5;
// further than any walk or dash goes in a frame: a swap or a teleport
const JUMP = 4;
// camera tilt from the ground, like a MOBA
const PITCH = MathUtils.degToRad(60);
const EDGE = 18;
const PAN = 34;
export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 1.45;
// roughly how tall the buildings are, for clicking on their roofs
const ROOF = 7;
// and the explorers, for pointing a teleport at them
const HEAD = 3;
const BODY = 0.9;

type Props = {
  game: Game;
  enabled: boolean;
  touch: boolean;
  shirt: string;
  name: string;
  gear: number;
  mastery: number;
  onPlace: (id: string | null) => void;
  onOpen: (id: string) => void;
  onPing: (x: number, z: number) => void;
  onEmote: (index: number) => void;
  onLock: (locked: boolean) => void;
};

export default function Hero({
  game,
  enabled,
  touch,
  shirt,
  name,
  gear,
  mastery,
  onPlace,
  onOpen,
  onPing,
  onEmote,
  onLock,
}: Props) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const character = useRef<CharacterHandle>(null);
  const sun = useRef<DirectionalLight>(null);
  const sunTarget = useMemo(() => new Object3D(), []);

  const state = useMemo(
    () => ({
      facing: Math.PI,
      speed: 0,
      place: null as string | null,
      revealed: { x: Infinity, z: Infinity },
      shadowRevealed: { x: Infinity, z: Infinity },
      saved: 0,
      // input
      mouse: { x: 0, y: 0, inside: false },
      held: false,
      reorder: 0,
      centre: false,
      snap: true,
      shift: { x: 0, z: 0 },
      stride: 0,
      stopRecall: null as (() => void) | null,
      recallStart: 0,
    }),
    [],
  );
  const tools = useMemo(
    () => ({
      ray: new Raycaster(),
      ndc: new Vector2(),
      floor: new Plane(new Vector3(0, 1, 0), 0),
      hit: new Vector3(),
      top: new Vector3(),
    }),
    [],
  );

  if (!game.fog && typeof document !== 'undefined') game.fog = createFog();

  // where on the ground a point on the screen lands
  const ground = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    tools.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    tools.ray.setFromCamera(tools.ndc, camera);
    return tools.ray.ray.intersectPlane(tools.floor, tools.hit)
      ? { x: tools.hit.x, z: tools.hit.z }
      : null;
  };

  // what's under a point on the screen: does the ray pass through the
  // column a building (or an explorer) stands in, anywhere between the
  // ground and its top? The nearest along the ray wins
  const under = (clientX: number, clientY: number) => {
    const point = ground(clientX, clientY);
    if (!point) return { point: null, spot: null, peer: null };
    const { ray } = tools.ray;
    const column = (x: number, z: number, height: number, radius: number) => {
      const t = (height - ray.origin.y) / ray.direction.y;
      tools.top.copy(ray.direction).multiplyScalar(t).add(ray.origin);
      const ax = tools.top.x;
      const az = tools.top.z;
      const dx = point.x - ax;
      const dz = point.z - az;
      // closest point to it on the ray's shadow, 0 = at the top
      const k = MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      return Math.hypot(ax + dx * k - x, az + dz * k - z) > radius ? null : k;
    };
    let spot: string | null = null;
    let peer: string | null = null;
    let best = Infinity;
    for (const p of SPOTS) {
      const k = column(p.x, p.z, ROOF, REACH[p.id]);
      if (k !== null && k < best) {
        best = k;
        spot = p.id;
      }
    }
    // explorers stand in front of buildings, so they win a tie
    for (const [id, other] of game.others) {
      if (!other.snaps.length) continue;
      const k = column(other.x, other.z, HEAD, BODY);
      if (k !== null) {
        peer = id;
        spot = null;
        break;
      }
    }
    return { point, spot, peer };
  };
  const pick = (clientX: number, clientY: number) => under(clientX, clientY).spot;

  // pointing a teleport: go there if it will do
  const teleportTo = (clientX: number, clientY: number) => {
    const target = targetAt(game, under(clientX, clientY));
    if (target) game.travel(target);
    else {
      play('nope');
      game.notify('🌀 Teleport to home, a place you found or another explorer');
    }
  };

  useEffect(() => {
    const { hero } = game;
    game.order = (x, z, mark = true) => {
      const path = findPath(hero, { x, z });
      if (!path) return;
      interrupt(game);
      hero.path = path;
      hero.recall = -1;
      hero.target = null;
      const end = path[path.length - 1];
      if (mark) game.marker = { x: end.x, z: end.z, t: performance.now() };
      else if (game.marker) Object.assign(game.marker, end);
    };
    // stop on your side of the building, not behind it
    game.visit = (id) => {
      const p = SPOTS.find((place) => place.id === id)!;
      const d = Math.hypot(hero.x - p.x, hero.z - p.z) || 1;
      const reach = REACH[id] + 1.2;
      game.order(
        p.x + ((hero.x - p.x) / d) * reach,
        p.z + ((hero.z - p.z) / d) * reach,
      );
      hero.target = id;
    };
    game.stop = () => {
      interrupt(game);
      hero.path = [];
      hero.target = null;
    };
    game.recall = () => {
      if (hero.recall >= 0) return;
      interrupt(game);
      hero.dash = null;
      hero.path = [];
      hero.target = null;
      hero.recall = 0;
    };
    game.cast = (id, aim) => cast(game, id as SkillId, aim);
    game.travel = (to) => travel(game, to);
    game.awaken = (id) => awaken(game, id);
  }, [game]);

  // mouse: right or left click to walk, hold to keep walking, click a
  // building to visit it, alt+click or G then click to ping, wheel to zoom.
  // touch: tap a building to visit it, tap anywhere after Ping to ping,
  // pinch to zoom
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    const touches = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    let tap: { id: number; x: number; y: number; t: number } | null = null;

    const command = (e: PointerEvent) => {
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
      state.mouse.inside = true;
      const point = ground(e.clientX, e.clientY);
      if (!point) return;
      if (game.picking) {
        // right-click cancels, like a MOBA's targeting
        if (e.button === 2) game.picking = false;
        else teleportTo(e.clientX, e.clientY);
        return;
      }
      if (e.altKey || game.armed) {
        game.armed = false;
        onPing(point.x, point.z);
        return;
      }
      const id = pick(e.clientX, e.clientY);
      play('move');
      if (id) {
        game.visit(id);
        return;
      }
      game.order(point.x, point.z);
      state.held = true;
    };
    const down = (e: PointerEvent) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse') {
        if (e.button !== 0 && e.button !== 2) return;
        command(e);
        return;
      }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 1)
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      else {
        tap = null;
        const [a, b] = [...touches.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
      state.mouse.inside = true;
      if (e.pointerType === 'mouse') {
        const over = enabled && e.target === el;
        if (game.picking) {
          // light up what you'd teleport to
          game.aim = over ? targetAt(game, under(e.clientX, e.clientY)) : null;
          game.hover = game.aim?.peer ? null : game.aim ? (game.aim.id === 'home' ? 'shop' : game.aim.id) : null;
          el.style.cursor = game.aim ? 'pointer' : 'crosshair';
        } else {
          game.aim = null;
          game.hover = over && !state.held ? pick(e.clientX, e.clientY) : null;
          el.style.cursor = game.hover ? 'pointer' : '';
        }
      }
      const last = touches.get(e.pointerId);
      if (!last) return;
      last.x = e.clientX;
      last.y = e.clientY;
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const now = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && now > 0)
          game.camera.zoom = MathUtils.clamp(
            (game.camera.zoom * pinch) / now,
            MIN_ZOOM,
            MAX_ZOOM,
          );
        pinch = now;
      }
    };
    const up = (e: PointerEvent) => {
      if (
        tap?.id === e.pointerId &&
        performance.now() - tap.t < TAP_TIME &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TAP_SLOP
      ) {
        const point = ground(e.clientX, e.clientY);
        const id = pick(e.clientX, e.clientY);
        if (game.picking) teleportTo(e.clientX, e.clientY);
        else if (point && game.armed) {
          game.armed = false;
          onPing(point.x, point.z);
        } else if (id) {
          play('move');
          game.visit(id);
        }
      }
      if (tap?.id === e.pointerId) tap = null;
      touches.delete(e.pointerId);
      if (!touches.size) state.held = false;
      pinch = 0;
    };
    const leave = () => {
      state.mouse.inside = false;
      game.hover = null;
    };
    const wheel = (e: WheelEvent) => {
      game.camera.zoom = MathUtils.clamp(
        game.camera.zoom + e.deltaY * 0.0012,
        MIN_ZOOM,
        MAX_ZOOM,
      );
    };
    const menu = (e: Event) => e.preventDefault();

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    document.addEventListener('mouseleave', leave);
    el.addEventListener('wheel', wheel, { passive: true });
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.removeEventListener('mouseleave', leave);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, game, enabled, onPing]);

  // keyboard: Space centres the camera, Y locks it, S stops, B recalls,
  // G arms a ping, Q W E R skills and D F spells (aimed at the cursor),
  // 1-6 use what's in the bag, Ctrl+1-6 emote, P opens the shop. Esc is the
  // HUD's
  useEffect(() => {
    if (!enabled || touch) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat && e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement) return;
      const digit = /^Digit([1-9])$/.exec(e.code);
      if (digit) {
        const n = Number(digit[1]) - 1;
        if (e.ctrlKey || e.metaKey) {
          // the browser may want these for its tabs
          e.preventDefault();
          if (n < EMOTES.length) onEmote(n);
        } else if (n < SLOTS) consumeSlot(game, n);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const skill = SKILLS.find((s) => `Key${s.key}` === e.code);
      if (skill) {
        const aim = state.mouse.inside ? ground(state.mouse.x, state.mouse.y) : null;
        game.cast(skill.id, aim);
        return;
      }
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          state.centre = true;
          break;
        case 'KeyY':
          game.camera.locked = !game.camera.locked;
          onLock(game.camera.locked);
          break;
        case 'KeyS':
        case 'KeyH':
          game.stop();
          break;
        case 'KeyB':
          game.recall();
          break;
        case 'KeyG':
          game.armed = true;
          break;
        case 'KeyP':
          game.openShop(true);
          break;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') state.centre = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, touch, game, state, onEmote, onLock]);

  useFrame((frame, delta) => {
    // generous clamp so slow devices still walk at full speed
    const dt = Math.min(delta, 0.1);
    const { hero } = game;
    const now = performance.now();

    // keep walking towards the cursor while the button is held
    if (state.held && enabled) {
      state.reorder -= dt;
      if (state.reorder <= 0 && state.mouse.inside) {
        state.reorder = 0.12;
        const point = ground(state.mouse.x, state.mouse.y);
        if (point) game.order(point.x, point.z, false);
      }
    }

    // follow the path
    const startX = hero.x;
    const startZ = hero.z;
    const wading = groundAt(hero.x, hero.z) === WATER;
    let budget = SPEED * (wading ? 0.7 : 1) * speedBoost(game, now) * dt;
    // dashing or teleporting: that moves the hero instead
    if (step(game, dt, now)) budget = 0;

    // or the joystick: steer directly, sliding along walls
    const stick = enabled && !hero.dash ? game.stick : null;
    if (stick) {
      interrupt(game);
      hero.path = [];
      hero.target = null;
      hero.recall = -1;
      let left = budget * Math.min(1, Math.hypot(stick.x, stick.z));
      const length = Math.hypot(stick.x, stick.z) || 1;
      const ux = stick.x / length;
      const uz = stick.z / length;
      // squeezed against a wall already: only ask for open ground underfoot
      const room = standable(hero.x, hero.z) ? standable : walkable;
      while (left > 1e-4) {
        const step = Math.min(left, 0.25);
        left -= step;
        const x = hero.x + ux * step;
        const z = hero.z + uz * step;
        if (room(x, z)) {
          hero.x = x;
          hero.z = z;
        } else if (room(x, hero.z)) hero.x = x;
        else if (room(hero.x, z)) hero.z = z;
        else break;
      }
      budget = 0;
    }
    while (budget > 0 && hero.path.length) {
      const next = hero.path[0];
      const dx = next.x - hero.x;
      const dz = next.z - hero.z;
      const d = Math.hypot(dx, dz);
      if (d <= budget) {
        hero.x = next.x;
        hero.z = next.z;
        hero.path.shift();
        budget -= d;
      } else {
        hero.x += (dx / d) * budget;
        hero.z += (dz / d) * budget;
        budget = 0;
      }
    }
    const moved = Math.hypot(hero.x - startX, hero.z - startZ);
    // a jump isn't a walk: no running on the spot, no turning, no footstep
    const jumped = moved > JUMP;
    // a zero-length frame would make the speed NaN, and the walk cycle with it
    if (dt > 0) state.speed = MathUtils.damp(state.speed, jumped ? 0 : moved / dt, 12, dt);
    // a teleport: jump the camera there too
    if (moved > 12) state.snap = true;
    else if (moved > 1e-4 && !jumped) {
      const target = Math.atan2(hero.x - startX, hero.z - startZ);
      const turn = Math.atan2(
        Math.sin(target - state.facing),
        Math.cos(target - state.facing),
      );
      state.facing += turn * (1 - Math.exp(-dt * 18));
      // footsteps, splashing in the river
      state.stride += moved;
      if (state.stride > STRIDE && !hero.dash) {
        state.stride = 0;
        play(wading ? 'wade' : 'step');
      }
    }
    hero.facing = state.facing;
    hear(hero.x, hero.z);
    if (enabled) tick(game, dt);

    // recall: channel, then teleport home (by the clock, like a teleport)
    if (hero.recall >= 0) {
      state.stopRecall ??= play('recall');
      state.recallStart ||= now;
      hero.recall = (now - state.recallStart) / (RECALL_TIME * 1000);
      if (hero.recall >= 1) {
        hero.recall = -1;
        hero.x = SPAWN.x;
        hero.z = SPAWN.z;
        state.snap = true;
        play('arrive');
      }
    }
    if (hero.recall < 0) state.recallStart = 0;
    if (hero.recall < 0 && state.stopRecall) {
      state.stopRecall();
      state.stopRecall = null;
    }

    const y = groundHeight(hero.x, hero.z);
    character.current?.pose({
      x: hero.x,
      y,
      z: hero.z,
      facing: state.facing,
      speed: state.speed,
      recall: hero.recall >= 0 ? hero.recall : hero.teleport ? hero.teleport.t : -1,
      teleport: !!hero.teleport,
      emote: hero.emote,
    });

    // fog of war: reveal as you go, remember it between visits
    const fog = game.fog;
    if (
      fog &&
      Math.hypot(hero.x - state.revealed.x, hero.z - state.revealed.z) > 0.8
    ) {
      fog.reveal(hero.x, hero.z, visionOf(game, now));
      state.revealed.x = hero.x;
      state.revealed.z = hero.z;
    }
    // and so does your shadow
    const shadow = hero.shadow;
    if (
      fog &&
      shadow &&
      Math.hypot(shadow.x - state.shadowRevealed.x, shadow.z - state.shadowRevealed.z) > 0.8
    ) {
      fog.reveal(shadow.x, shadow.z, SHADOW_VISION);
      state.shadowRevealed.x = shadow.x;
      state.shadowRevealed.z = shadow.z;
    }
    if (fog && now - state.saved > 3000) {
      state.saved = now;
      fog.save();
    }
    const vision = fogUniforms.uVision.value;
    vision[0].set(hero.x, hero.z, visionOf(game, now));
    let count = 1;
    if (shadow) vision[count++].set(shadow.x, shadow.z, SHADOW_VISION);
    for (const other of game.others.values()) {
      if (count >= MAX_VISION) break;
      // not placed yet: it would lift the fog at the centre of the map
      if (!other.snaps.length) continue;
      vision[count++].set(other.x, other.z, VISION * 0.85);
    }
    fogUniforms.uVisionCount.value = count;
    fogUniforms.uHero.value.set(hero.x, y + 1, hero.z);

    const place = enabled ? (placeAt(hero.x, hero.z)?.id ?? null) : null;
    if (place !== state.place) {
      state.place = place;
      onPlace(place);
    }
    const spot = enabled ? (spotAt(hero.x, hero.z)?.id ?? null) : null;
    game.place = spot;
    // walked up to the building that was clicked
    if (hero.target && !hero.path.length && !hero.dash) {
      if (spot === hero.target) {
        if (spot === 'shop') game.openShop();
        else if (PLACES.some((p) => p.id === spot)) onOpen(spot);
        else game.awaken(spot);
      }
      hero.target = null;
    }

    // camera: locked on you, or free with edge panning (Y toggles, Space centres)
    const cam = game.camera;
    if (cam.peek) {
      cam.x = cam.peek.x;
      cam.z = cam.peek.z;
    } else if (cam.locked || state.centre || state.snap || !enabled) {
      const k = state.snap ? 1 : 1 - Math.exp(-dt * 10);
      cam.x += (hero.x - cam.x) * k;
      cam.z += (hero.z - cam.z) * k;
    } else if (!touch && state.mouse.inside) {
      const { width, height } = frame.size;
      const { x, y: my } = state.mouse;
      const pan = PAN * cam.zoom * dt;
      if (x < EDGE) cam.x -= pan;
      if (x > width - EDGE) cam.x += pan;
      if (my < EDGE) cam.z -= pan;
      if (my > height - EDGE) cam.z += pan;
    }
    state.snap = false;
    cam.x = MathUtils.clamp(cam.x, -HALF + 6, HALF - 6);
    cam.z = MathUtils.clamp(cam.z, -HALF + 6, HALF - 6);
    const portrait = frame.size.width < frame.size.height;
    // phones on their side sit close in, like a mobile MOBA
    const distance = (portrait ? 72 : touch ? 30 : 50) * cam.zoom;
    const { shift } = state;
    shift.x = MathUtils.damp(shift.x, cam.shift.x * cam.zoom, 6, dt);
    shift.z = MathUtils.damp(shift.z, cam.shift.z * cam.zoom, 6, dt);
    const lookX = cam.x + shift.x;
    const lookZ = cam.z + shift.z;
    camera.position.set(
      lookX,
      Math.sin(PITCH) * distance,
      lookZ + Math.cos(PITCH) * distance,
    );
    camera.lookAt(lookX, 0, lookZ);
    camera.updateMatrixWorld();

    // the ground the camera sees, for the minimap
    cam.view = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([nx, ny]) => {
      tools.ndc.set(nx, ny);
      tools.ray.setFromCamera(tools.ndc, camera);
      return tools.ray.ray.intersectPlane(tools.floor, tools.hit)
        ? [{ x: tools.hit.x, z: tools.hit.z }]
        : [];
    });

    // the sun's shadow box follows the camera
    sun.current!.position.set(cam.x + 18, 40, cam.z + 14);
    sunTarget.position.set(cam.x, 0, cam.z);
    sunTarget.updateMatrixWorld();
  });

  return (
    <>
      <primitive object={sunTarget} />
      <directionalLight
        ref={sun}
        target={sunTarget}
        color='#fff1d6'
        intensity={2.6}
        castShadow
        shadow-mapSize={touch ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={110}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <Character ref={character} shirt={shirt} name={name} gear={gear} mastery={mastery} self />
    </>
  );
}
