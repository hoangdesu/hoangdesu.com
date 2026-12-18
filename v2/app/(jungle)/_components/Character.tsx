'use client';

// One explorer in the jungle, yours or another visitor's: the animated
// avatar with a torch, a name tag, emote bubbles (a dance, and a mastery
// crest), the gear bought at the market, and the column of light that
// carries you home on a recall

import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  Suspense,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';

import {
  Avatar,
  type AvatarHandle,
  ConicalHat,
} from '../../world/_components/Avatar';
import { DANCE, EMOTES, MASTERY } from './game';
import { MAX_MASTERY } from './people';

export type Pose = {
  x: number;
  y: number;
  z: number;
  facing: number;
  speed: number;
  // 0..1 while recalling or teleporting, otherwise -1
  recall: number;
  // the channel is a teleport (purple) rather than a recall (blue)
  teleport?: boolean;
  emote: { index: number; t: number } | null;
};

export type CharacterHandle = { pose: (pose: Pose) => void };

const EMOTE_TIME = 3000;
// bigger than life, like a MOBA hero, so you can see the legs move from up
// here; the gait is picked for this size so the feet don't skate
export const SCALE = 1.5;
const MOTES = 14;
const BURST_TIME = 500;
const CHANNEL = { recall: '#4fb8ff', teleport: '#b06bff' };

// the bits in a profile's `gear` (see shop.ts)
export const LANTERN = 1;
export const KITE = 2;

// mastery is how many of the seven places you've found
const RANKS: [number, string, string, string][] = [
  [0, 'Người mới', 'Newcomer', '#9aa5a0'],
  [1, 'Lữ khách', 'Wanderer', '#c98a4b'],
  [3, 'Thợ rừng', 'Woodsman', '#d6dde0'],
  [5, 'Nhà thám hiểm', 'Explorer', '#f2c14e'],
  [MAX_MASTERY, 'Chúa tể rừng xanh', 'Master of the jungle', '#59e0a8'],
];
const rankOf = (level: number) => RANKS.filter(([from]) => level >= from).pop()!;

function Torch() {
  const flame = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flame.current!.scale.y = 1 + Math.sin(t * 13) * 0.15 + Math.sin(t * 7) * 0.1;
  });
  return (
    <group position={[0, -0.02, 0.04]} rotation-x={0.5}>
      <mesh position-y={0.1}>
        <cylinderGeometry args={[0.02, 0.025, 0.42, 6]} />
        <meshStandardMaterial color='#4a3220' />
      </mesh>
      <mesh ref={flame} position-y={0.37}>
        <coneGeometry args={[0.06, 0.2, 8]} />
        <meshBasicMaterial color='#ffb347' toneMapped={false} />
      </mesh>
    </group>
  );
}

const glow = {
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  toneMapped: false,
} as const;

// a red paper lantern floating at your shoulder
function Lantern() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current!.position.y = 3 + Math.sin(t * 2) * 0.15;
    ref.current!.rotation.z = Math.sin(t * 1.4) * 0.15;
  });
  return (
    <group ref={ref} position={[0.9, 3, -0.2]}>
      <mesh scale={[1, 1.25, 1]}>
        <sphereGeometry args={[0.32, 14, 10]} />
        <meshBasicMaterial color='#e0432f' toneMapped={false} />
      </mesh>
      <mesh scale={[1.5, 1.5, 1.5]}>
        <sphereGeometry args={[0.32, 10, 8]} />
        <meshBasicMaterial color='#ff9a4a' opacity={0.25} {...glow} />
      </mesh>
      {[-0.4, 0.4].map((y) => (
        <mesh key={y} position-y={y}>
          <cylinderGeometry args={[0.13, 0.13, 0.08, 10]} />
          <meshBasicMaterial color='#f2c14e' toneMapped={false} />
        </mesh>
      ))}
      <mesh position-y={-0.62}>
        <cylinderGeometry args={[0.015, 0.06, 0.3, 6]} />
        <meshBasicMaterial color='#f2c14e' toneMapped={false} />
      </mesh>
    </group>
  );
}

// a diamond kite on a long string, flying north of you so it's up the
// screen (the camera never turns), whichever way you face
function Kite() {
  const level = useRef<Group>(null);
  const kite = useRef<Group>(null);
  const line = useRef<Mesh>(null);
  const shapes = useMemo(() => {
    const half = (side: number) => {
      const shape = new Shape();
      shape.moveTo(0, 0.9);
      shape.lineTo(side * 0.65, 0.1);
      shape.lineTo(0, -1.1);
      shape.closePath();
      return new ShapeGeometry(shape);
    };
    return [half(-1), half(1)];
  }, []);
  // made here rather than by R3F, so R3F won't clean them up
  useEffect(() => () => shapes.forEach((shape) => shape.dispose()), [shapes]);
  const tools = useMemo(
    () => ({ from: new Vector3(0.3, 2.2, 0.3), to: new Vector3(), up: new Vector3(0, 1, 0) }),
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // undo the explorer's turning
    level.current!.rotation.y = -(level.current!.parent?.rotation.y ?? 0);
    const k = kite.current!;
    k.position.set(1.5 + Math.sin(t * 0.7) * 1.2, 7 + Math.sin(t * 1.1) * 0.5, -4 + Math.cos(t * 0.9) * 0.6);
    // face the camera, give or take the wind
    k.rotation.set(-1, 0, Math.sin(t * 1.3) * 0.25);
    k.children.slice(2).forEach((bow, n) => {
      bow.position.x = Math.sin(t * 4 + n) * 0.15 * (n + 1);
    });
    // the string, from your hand up to the kite
    const { from, to, up } = tools;
    to.copy(k.position).sub(from);
    const m = line.current!;
    m.position.copy(from).addScaledVector(to, 0.5);
    m.scale.set(1, to.length(), 1);
    m.quaternion.setFromUnitVectors(up, to.normalize());
  });
  return (
    <group ref={level}>
      <group ref={kite}>
        <mesh geometry={shapes[0]}>
          <meshBasicMaterial color='#e63946' side={DoubleSide} toneMapped={false} />
        </mesh>
        <mesh geometry={shapes[1]}>
          <meshBasicMaterial color='#f2c14e' side={DoubleSide} toneMapped={false} />
        </mesh>
        {/* the tail of bows */}
        {[0, 1, 2].map((n) => (
          <mesh key={n} position={[0, -1.4 - n * 0.45, 0]} rotation-z={Math.PI / 4}>
            <planeGeometry args={[0.2, 0.2]} />
            <meshBasicMaterial color={n % 2 ? '#2a9d8f' : '#e63946'} side={DoubleSide} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <mesh ref={line}>
        <cylinderGeometry args={[0.012, 0.012, 1, 3, 1, true]} />
        <meshBasicMaterial color='#f4ecd8' transparent opacity={0.6} toneMapped={false} />
      </mesh>
    </group>
  );
}

// streaks of light, fading out towards the top: scrolled upwards, they
// make the column look like it's pouring into the sky
let streaks: CanvasTexture | null = null;
function streakTexture() {
  if (streaks) return streaks;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < 64; x += 2) {
    const v = 90 + Math.random() * 165;
    const fade = ctx.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.15, `rgb(${v},${v},${v})`);
    fade.addColorStop(1, `rgb(${v * 0.6},${v * 0.6},${v * 0.6})`);
    ctx.fillStyle = fade;
    ctx.fillRect(x, 0, 2, 128);
  }
  // fade out at the top (v = 1 is drawn at the canvas top)
  ctx.globalCompositeOperation = 'multiply';
  const top = ctx.createLinearGradient(0, 0, 0, 128);
  top.addColorStop(0, '#000');
  top.addColorStop(0.6, '#fff');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, 64, 128);
  streaks = new CanvasTexture(canvas);
  streaks.wrapS = RepeatWrapping;
  return streaks;
}

// a column of light and motes spiralling up, quicker and brighter as the
// channel fills; it squeezes you up into the sky and flashes when you go
function Channel({ beam, motes }: { beam: React.Ref<Mesh>; motes: React.Ref<Group> }) {
  const texture = useMemo(streakTexture, []);
  return (
    <>
      <mesh ref={beam} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 24, 1, true]} />
        <meshBasicMaterial alphaMap={texture} transparent depthWrite={false} toneMapped={false} side={DoubleSide} />
      </mesh>
      <group ref={motes} visible={false}>
        {Array.from({ length: MOTES }, (_, k) => (
          <mesh key={k}>
            <octahedronGeometry args={[0.13, 0]} />
            <meshBasicMaterial {...glow} />
          </mesh>
        ))}
      </group>
    </>
  );
}

export const Character = forwardRef<
  CharacterHandle,
  { shirt: string; name: string; self?: boolean; gear?: number; mastery?: number }
>(function Character({ shirt, name, self = false, gear = 0, mastery = 0 }, ref) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const avatar = useRef<AvatarHandle>(null);
  const beam = useRef<Mesh>(null);
  const motes = useRef<Group>(null);
  const [emote, setEmote] = useState<{ index: number; t: number } | null>(null);
  // nothing shows until there is somewhere to show it
  const [placed, setPlaced] = useState(false);
  const shown = useRef<number>(0);
  const channel = useRef({ last: -1, burst: 0, colour: CHANNEL.recall });

  useImperativeHandle(ref, () => ({
    pose({ x, y, z, facing, speed, recall, teleport = false, emote: next }) {
      const now = performance.now();
      const g = root.current!;
      g.position.set(x, y, z);
      g.rotation.y = facing;
      if (!g.visible) {
        g.visible = true;
        setPlaced(true);
      }
      const live = next && now - next.t < EMOTE_TIME ? next : null;
      const dancing = live?.index === DANCE;
      avatar.current?.update(dancing ? 0 : speed / SCALE, true);

      // the recall or teleport channel
      const c = channel.current;
      if (recall >= 0) c.colour = teleport ? CHANNEL.teleport : CHANNEL.recall;
      // it finished (rather than being cancelled half way): flash
      if (recall < 0 && c.last > 0.85) c.burst = now;
      c.last = recall;
      const burst = (now - c.burst) / BURST_TIME;
      const b = beam.current!;
      const m = motes.current!;
      const bm = b.material as MeshBasicMaterial;
      b.visible = recall >= 0 || burst < 1;
      m.visible = recall >= 0;
      bm.color.set(c.colour);
      if (recall >= 0) {
        const pulse = Math.sin(now / 70) * 0.04;
        b.scale.set(0.55 + recall * 0.25 + pulse, 4 + recall * 8, 0.55 + recall * 0.25 + pulse);
        b.position.y = b.scale.y / 2;
        bm.opacity = 0.35 + recall * 0.55;
        // the streaks turn, faster as it fills
        bm.alphaMap!.offset.x = -now / (2600 - recall * 1800);
        const spin = now / (420 - recall * 260);
        m.children.forEach((mote, k) => {
          const rise = (k / MOTES + now / (1600 - recall * 900)) % 1;
          const a = spin + (k / MOTES) * Math.PI * 2;
          const r = 1.1 - rise * 0.6;
          mote.position.set(Math.cos(a) * r, rise * (3.5 + recall * 3), Math.sin(a) * r);
          mote.rotation.y = a * 2;
          const mm = (mote as Mesh).material as MeshBasicMaterial;
          mm.color.set(c.colour);
          mm.opacity = Math.sin(rise * Math.PI) * (0.5 + recall * 0.5);
        });
      } else if (burst < 1) {
        b.scale.set(0.9 + burst * 2.4, 12 * (1 - burst * 0.5), 0.9 + burst * 2.4);
        b.position.y = b.scale.y / 2;
        bm.opacity = 1 - burst;
      }

      // squeezed thin and tall in the last moments of a channel, then a hop
      // or a spin for the dance
      const s = body.current;
      const squeeze = recall > 0.8 ? (recall - 0.8) / 0.2 : 0;
      const pop = burst < 1 ? Math.sin(burst * Math.PI) * 0.15 : 0;
      // (not there yet while the model loads)
      if (s) s.scale.set(
        SCALE * (1 - squeeze * 0.45 + pop),
        SCALE * (1 + squeeze * 0.35 - pop),
        SCALE * (1 - squeeze * 0.45 + pop),
      );
      if (!s) {
        // the stand-in capsule
      } else if (dancing) {
        const t = (now - live!.t) / 1000;
        s.position.y = Math.abs(Math.sin(t * 7)) * 0.35;
        s.rotation.y = Math.sin(t * 3.5) * 1.2 + t * 2;
      } else {
        s.position.y = squeeze * 0.3;
        s.rotation.y = 0;
      }

      if ((live?.t ?? 0) !== shown.current) {
        shown.current = live?.t ?? 0;
        setEmote(live);
      }
    },
  }));

  const [, rank, rankEn, rankColour] = rankOf(mastery);

  return (
    <group ref={root} visible={false}>
      <Suspense
        fallback={
          <mesh position-y={0.9 * SCALE} scale={SCALE}>
            <capsuleGeometry args={[0.28, 1, 4, 8]} />
            <meshStandardMaterial color={shirt} />
          </mesh>
        }
      >
        <group ref={body} scale={SCALE}>
          <Avatar ref={avatar} shirt={shirt} hat={<ConicalHat />} hand={<Torch />} />
        </group>
      </Suspense>
      <Channel beam={beam} motes={motes} />
      {gear & LANTERN ? <Lantern /> : null}
      {gear & KITE ? <Kite /> : null}
      {placed && (
        <Html
          center
          position={[0, 3.4, 0]}
          pointerEvents='none'
          zIndexRange={[20, 0]}
        >
          <div className='pointer-events-none flex select-none flex-col items-center whitespace-nowrap'>
            {emote &&
              (emote.index === MASTERY ? (
                <span key={emote.t} className='mb-1 flex animate-panel-in flex-col items-center drop-shadow-lg'>
                  <span
                    className='flex h-14 w-12 items-center justify-center text-2xl font-bold text-[#1d140a]'
                    style={{
                      background: `linear-gradient(160deg, #fff8, transparent 45%), ${rankColour}`,
                      clipPath: 'polygon(50% 0, 100% 22%, 100% 70%, 50% 100%, 0 70%, 0 22%)',
                    }}
                  >
                    {mastery}
                  </span>
                  <span
                    className='-mt-1 rounded-md bg-black/70 px-2 py-0.5 text-[11px]'
                    style={{ color: rankColour }}
                  >
                    {rank} · {rankEn}
                  </span>
                </span>
              ) : (
                <span key={emote.t} className='mb-1 animate-panel-in text-3xl drop-shadow'>
                  {EMOTES[emote.index]}
                </span>
              ))}
            <span
              className='rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-normal text-white'
              style={{ borderBottom: `2px solid ${shirt}` }}
            >
              {self ? `${name} (you)` : name}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
});
