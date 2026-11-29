'use client';

import { useKeyboardControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  type MutableRefObject,
  type RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  DirectionalLight,
  DoubleSide,
  Group,
  MathUtils,
  Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three';

import { Avatar, type AvatarHandle, ConicalHat } from './Avatar';

export type Control = 'forward' | 'back' | 'left' | 'right' | 'run' | 'jump';
export type Joystick = { x: number; y: number; jump: boolean };
export type Teleport = {
  x: number;
  z: number;
  yaw: number;
  key: number;
  pitch?: number;
  distance?: number;
};
export type WalkTo = { x: number; z: number; key: number };
export type Collider = { x: number; z: number; r: number };

export type CameraRig = {
  yaw: number;
  pitch: number;
  distance: number;
  minDistance: number;
  maxDistance: number;
  maxPitch: number;
};

// Everything the controller needs to know about a map
export type Level = {
  spawn: [number, number];
  camera: CameraRig;
  cameraTouch?: Partial<CameraRig>;
  groundHeight: (x: number, z: number) => number | null;
  colliders: Collider[];
  zoneAt: (x: number, z: number) => string | null;
  // keep the follow camera out of buildings
  clampCamera?: (camera: Vector3, player: Vector3) => void;
  // a board or wall panel the camera can frame for reading, if any;
  // `normal` is the direction it faces on the ground plane (default +z)
  frame?: (id: string) => {
    center: [number, number, number];
    width: number;
    height: number;
    normal?: [number, number];
  } | null;
  // frame a zone's panel by itself once the player stands still in front of it
  autoFrame?: boolean;
  light: {
    direction: [number, number, number];
    color: string;
    intensity: number;
  };
};

const RADIUS = 0.3;
const WALK = 5.2;
const RUN = 9;
const JUMP = 5.4;
const GRAVITY = 16;

type Props = {
  level: Level;
  enabled: boolean;
  touch?: boolean;
  joystick: MutableRefObject<Joystick>;
  reading: string | null;
  teleport: Teleport | null;
  walkTo?: WalkTo | null;
  shirt: string;
  carry?: 'lantern' | 'coffee';
  onZone: (id: string | null) => void;
  onLeaveReading: () => void;
  onArrive?: () => void;
  // receives the player's position every frame, for things that react to it
  track?: MutableRefObject<Vector3>;
};

function blocked(
  colliders: Collider[],
  x: number,
  z: number,
  fromX: number,
  fromZ: number,
) {
  for (const c of colliders) {
    const reach = c.r + RADIUS;
    const d = Math.hypot(x - c.x, z - c.z);
    // only block moves that go further into a collider, so nobody gets stuck
    if (d < reach && d < Math.hypot(fromX - c.x, fromZ - c.z)) return true;
  }
  return false;
}

// Third-person controller: WASD, joystick or tap-to-walk; drag to orbit the camera
export default function Player({
  level,
  enabled,
  touch = false,
  joystick,
  reading,
  teleport,
  walkTo,
  shirt,
  carry = 'lantern',
  onZone,
  onLeaveReading,
  onArrive,
  track,
}: Props) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const gl = useThree((state) => state.gl);
  const [, getKeys] = useKeyboardControls<Control>();
  const rig = useMemo(
    () => ({ ...level.camera, ...(touch ? level.cameraTouch : {}) }),
    [level, touch],
  );

  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const limbs = useRef<Limbs>({
    legL: null,
    legR: null,
    armL: null,
    armR: null,
  });
  const sun = useRef<DirectionalLight>(null);
  const avatar = useRef<AvatarHandle>(null);
  const sunTarget = useMemo(() => new Object3D(), []);

  const state = useMemo(
    () => ({
      position: new Vector3(level.spawn[0], 0, level.spawn[1]),
      velocity: new Vector3(),
      vy: 0,
      grounded: true,
      jumpHeld: false,
      facing: level.camera.yaw + Math.PI,
      phase: 0,
      zone: null as string | null,
      orbit: { yaw: rig.yaw, pitch: rig.pitch, distance: rig.distance },
      look: new Vector3(level.spawn[0], 1.3, level.spawn[1]),
      snap: true,
      goal: null as { x: number; z: number } | null,
      stuck: 0,
      idle: 0,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level],
  );
  const scratch = useMemo(
    () => ({
      forward: new Vector3(),
      right: new Vector3(),
      target: new Vector3(),
      camera: new Vector3(),
    }),
    [],
  );

  useEffect(() => {
    state.orbit.pitch = rig.pitch;
    state.orbit.distance = rig.distance;
  }, [rig, state]);

  // drag anywhere on the canvas to look around; scroll or pinch to zoom
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const zoom = (distance: number) => {
      state.orbit.distance = MathUtils.clamp(
        distance,
        rig.minDistance,
        rig.maxDistance,
      );
    };
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) pinch = spread();
    };
    const move = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      if (pointers.size === 2) {
        last.x = e.clientX;
        last.y = e.clientY;
        const now = spread();
        if (pinch > 0 && now > 0) zoom((state.orbit.distance * pinch) / now);
        pinch = now;
        return;
      }
      const { orbit } = state;
      orbit.yaw -= (e.clientX - last.x) * 0.005;
      orbit.pitch = MathUtils.clamp(
        orbit.pitch + (e.clientY - last.y) * 0.004,
        0.05,
        rig.maxPitch,
      );
      last.x = e.clientX;
      last.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    const wheel = (e: WheelEvent) =>
      zoom(state.orbit.distance + e.deltaY * 0.005);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, state, rig]);

  useEffect(() => {
    if (!teleport) return;
    state.position.set(
      teleport.x,
      level.groundHeight(teleport.x, teleport.z) ?? 0,
      teleport.z,
    );
    state.velocity.set(0, 0, 0);
    state.orbit.yaw = teleport.yaw;
    if (teleport.pitch !== undefined) state.orbit.pitch = teleport.pitch;
    if (teleport.distance !== undefined)
      state.orbit.distance = teleport.distance;
    state.facing = teleport.yaw + Math.PI;
    state.goal = null;
    state.snap = true;
  }, [teleport, state, level]);

  useEffect(() => {
    state.goal = walkTo ? { x: walkTo.x, z: walkTo.z } : null;
    state.stuck = 0;
  }, [walkTo, state]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { position, velocity, orbit } = state;
    const keys = getKeys();
    const stick = joystick.current;

    let ix = Number(keys.right) - Number(keys.left) + stick.x;
    let iz = Number(keys.forward) - Number(keys.back) + stick.y;
    const amount = Math.hypot(ix, iz);
    if (amount > 1) {
      ix /= amount;
      iz /= amount;
    }
    if (!enabled) ix = iz = 0;
    if (reading) {
      if (amount > 0.3) onLeaveReading();
      ix = iz = 0;
    }

    // walk relative to where the camera looks
    const { forward, right } = scratch;
    forward.set(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
    right.set(Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw));
    // a fully pushed thumbstick runs, since phones have no Shift key
    const running = keys.run || Math.hypot(stick.x, stick.y) > 0.9;
    const speed = running ? RUN : WALK;
    scratch.target
      .copy(forward)
      .multiplyScalar(iz * speed)
      .addScaledVector(right, ix * speed);

    // tap-to-walk: head for the goal until something else takes over
    if (state.goal && (amount > 0.1 || !enabled)) state.goal = null;
    if (state.goal) {
      const dx = state.goal.x - position.x;
      const dz = state.goal.z - position.z;
      const left = Math.hypot(dx, dz);
      const before = left;
      if (left < 0.35 || state.stuck > 0.6) {
        state.goal = null;
        onArrive?.();
      } else {
        const pace = Math.min(RUN * 0.8, left * 2.5 + 1);
        scratch.target.set((dx / left) * pace, 0, (dz / left) * pace);
      }
      state.stuck =
        before > 0 && velocity.length() < 0.3 ? state.stuck + dt : 0;
    }
    velocity.lerp(scratch.target, 1 - Math.exp(-dt * 10));

    const ground = level.groundHeight(position.x, position.z) ?? 0;
    const canStand = (x: number, z: number) => {
      const h = level.groundHeight(x, z);
      return (
        h !== null &&
        h - position.y < 0.5 &&
        !blocked(level.colliders, x, z, position.x, position.z)
      );
    };
    const nx = position.x + velocity.x * dt;
    if (canStand(nx, position.z)) position.x = nx;
    else velocity.x = 0;
    const nz = position.z + velocity.z * dt;
    if (canStand(position.x, nz)) position.z = nz;
    else velocity.z = 0;

    const jump = enabled && !reading && (keys.jump || stick.jump);
    if (jump && !state.jumpHeld && state.grounded) {
      state.vy = JUMP;
      state.grounded = false;
    }
    state.jumpHeld = jump;
    const floor = level.groundHeight(position.x, position.z) ?? ground;
    state.vy -= GRAVITY * dt;
    position.y += state.vy * dt;
    if (position.y <= floor || (state.grounded && position.y - floor < 0.3)) {
      position.y = floor;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.grounded = false;
    }

    // turn to face the direction of travel and animate the walk cycle
    const moving = Math.hypot(velocity.x, velocity.z);
    if (moving > 0.2) {
      const target = Math.atan2(velocity.x, velocity.z);
      const diff = Math.atan2(
        Math.sin(target - state.facing),
        Math.cos(target - state.facing),
      );
      state.facing += diff * (1 - Math.exp(-dt * 12));
    }
    avatar.current?.update(moving, state.grounded);
    // the simple built-in figure, shown while the model loads
    state.phase += dt * moving * 1.7;
    const stride = Math.min(moving / WALK, 1.3);
    const swing = Math.sin(state.phase) * 0.75 * stride;
    const { legL, legR, armL, armR } = limbs.current;
    const air = state.grounded ? 0 : 0.6;
    if (legL && legR && armL && armR) {
      legL.rotation.x = swing - air;
      legR.rotation.x = -swing - air * 0.4;
      armL.rotation.x = -swing * 0.8 - air;
      armR.rotation.x = swing * 0.5 - air * 0.6;
    }
    body.current!.position.y = avatar.current
      ? 0
      : Math.abs(Math.cos(state.phase)) * 0.06 * stride +
        Math.sin(clock.elapsedTime * 2) * 0.01;

    // stand still in front of a panel for a moment and the camera reads it
    const panel =
      level.autoFrame && state.zone ? level.frame?.(state.zone) : null;
    const still = amount < 0.1 && moving < 0.3 && !state.goal;
    state.idle = panel && still ? state.idle + dt : 0;
    const framedId =
      reading ?? (panel && state.idle > 0.45 ? state.zone : null);
    const frame = framedId ? level.frame?.(framedId) : null;
    if (frame && !reading && state.idle - dt <= 0.45) {
      // afterwards the follow camera comes back facing the same way
      const [nx, nz] = frame.normal ?? [0, 1];
      orbit.yaw = Math.atan2(nx, nz);
    }
    root.current!.position.copy(position);
    track?.current.copy(position);
    // step out of the way while the camera frames a board
    root.current!.visible = !frame;
    root.current!.rotation.y = state.facing;

    const zone = enabled ? level.zoneAt(position.x, position.z) : null;
    if (zone !== state.zone) {
      state.zone = zone;
      onZone(zone);
    }

    // camera: follow behind the player, or frame the board being read
    const look = scratch.target;
    const camTarget = scratch.camera;
    if (frame) {
      const [bx, by, bz] = frame.center;
      const vertical = MathUtils.degToRad(camera.fov / 2);
      const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
      const distance = Math.max(
        (frame.height + 0.8) / 2 / Math.tan(vertical),
        (frame.width + 0.6) / 2 / Math.tan(horizontal),
      );
      const [nx, nz] = frame.normal ?? [0, 1];
      look.set(bx, by + 0.1, bz);
      camTarget.set(bx + nx * distance, by + 0.1, bz + nz * distance);
    } else {
      look.set(position.x, position.y + 1.4, position.z);
      camTarget.set(
        Math.sin(orbit.yaw) * Math.cos(orbit.pitch),
        Math.sin(orbit.pitch),
        Math.cos(orbit.yaw) * Math.cos(orbit.pitch),
      );
      camTarget.multiplyScalar(orbit.distance).add(look);
      level.clampCamera?.(camTarget, position);
      camTarget.y = Math.max(camTarget.y, position.y + 0.4);
    }
    const ease = state.snap ? 1 : 1 - Math.exp(-dt * (frame ? 4 : 9));
    state.snap = false;
    camera.position.lerp(camTarget, ease);
    state.look.lerp(look, ease);
    camera.lookAt(state.look);

    // keep the shadow map of the sun (or moon) centred on the player
    const [lx, ly, lz] = level.light.direction;
    sun.current!.position.set(
      position.x + lx * 30,
      position.y + ly * 30,
      position.z + lz * 30,
    );
    sunTarget.position.copy(position);
    sunTarget.updateMatrixWorld();
  });

  return (
    <>
      <primitive object={sunTarget} />
      <directionalLight
        ref={sun}
        target={sunTarget}
        color={level.light.color}
        intensity={level.light.intensity}
        castShadow
        shadow-mapSize={touch ? [512, 512] : [1024, 1024]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-far={60}
        shadow-bias={-0.0005}
      />
      <group ref={root}>
        <group ref={body}>
          <Suspense
            fallback={<Visitor shirt={shirt} limbs={limbs} carry={carry} />}
          >
            <Avatar
              ref={avatar}
              shirt={shirt}
              hat={<ConicalHat />}
              hand={carry === 'coffee' ? <IcedCoffee /> : <HandLantern />}
            />
          </Suspense>
        </group>
      </group>
    </>
  );
}

type Limbs = Record<'legL' | 'legR' | 'armL' | 'armR', Group | null>;

const SKIN = '#e9b98f';

// The visitor: a little character in a nón lá (conical hat), carrying a
// lantern in Hội An or an iced coffee (cà phê sữa đá) in Saigon
function Visitor({
  shirt,
  limbs,
  carry,
}: {
  shirt: string;
  limbs: RefObject<Limbs>;
  carry: 'lantern' | 'coffee';
}) {
  const set = (key: keyof Limbs) => (el: Group | null) => {
    limbs.current![key] = el;
  };

  return (
    <group>
      {[-1, 1].map((side) => (
        <group
          key={side}
          ref={set(side < 0 ? 'legL' : 'legR')}
          position={[side * 0.1, 0.82, 0]}
        >
          <mesh position={[0, -0.38, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.6, 4, 8]} />
            <meshStandardMaterial color='#2a2d3d' />
          </mesh>
          <mesh position={[0, -0.8, 0.05]} castShadow>
            <boxGeometry args={[0.13, 0.07, 0.24]} />
            <meshStandardMaterial color='#3a2618' />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.1, 0]} scale={[1, 1, 0.75]} castShadow>
        <capsuleGeometry args={[0.19, 0.36, 4, 12]} />
        <meshStandardMaterial color={shirt} roughness={0.8} />
      </mesh>
      {[-1, 1].map((side) => (
        <group
          key={side}
          ref={set(side < 0 ? 'armL' : 'armR')}
          position={[side * 0.25, 1.32, 0]}
        >
          <mesh position={[0, -0.25, 0]} rotation-z={side * 0.08} castShadow>
            <capsuleGeometry args={[0.055, 0.4, 4, 8]} />
            <meshStandardMaterial color={shirt} roughness={0.8} />
          </mesh>
          <mesh position={[side * 0.03, -0.52, 0]}>
            <sphereGeometry args={[0.055, 10, 8]} />
            <meshStandardMaterial color={SKIN} />
          </mesh>
          {side > 0 && (
            <group>
              {carry === 'coffee' ? <IcedCoffee /> : <HandLantern />}
            </group>
          )}
        </group>
      ))}
      <mesh position={[0, 1.44, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.1, 8]} />
        <meshStandardMaterial color={SKIN} />
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <sphereGeometry args={[0.17, 20, 16]} />
        <meshStandardMaterial color={SKIN} />
      </mesh>
      <mesh position={[0, 1.63, -0.025]} scale={[1.04, 1, 1.02]}>
        <sphereGeometry
          args={[0.172, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]}
        />
        <meshStandardMaterial color='#1c1410' />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.06, 1.61, 0.155]}>
          <sphereGeometry args={[0.022, 8, 8]} />
          <meshBasicMaterial color='#140c08' />
        </mesh>
      ))}
      {/* nón lá */}
      <mesh position={[0, 1.84, 0]} rotation-x={-0.08} castShadow>
        <coneGeometry args={[0.4, 0.26, 28, 1, true]} />
        <meshStandardMaterial
          color='#f2dfa8'
          emissive='#5a4520'
          emissiveIntensity={0.5}
          roughness={0.9}
          flatShading
          side={DoubleSide}
        />
      </mesh>
    </group>
  );
}

function HandLantern() {
  const lantern = useRef<Group>(null);
  useFrame(({ clock }) => {
    lantern.current!.rotation.x = Math.sin(clock.elapsedTime * 3) * 0.15;
  });

  return (
    <group position={[0.03, -0.55, 0.05]}>
      <mesh position={[0, -0.02, 0.12]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.012, 0.012, 0.3, 4]} />
        <meshStandardMaterial color='#3d2416' />
      </mesh>
      <group ref={lantern} position={[0, -0.02, 0.26]}>
        <mesh position={[0, -0.16, 0]}>
          <sphereGeometry args={[0.09, 12, 8]} />
          <meshBasicMaterial color='#ff4a2e' toneMapped={false} />
        </mesh>
        <pointLight
          position={[0, -0.16, 0]}
          color='#ffae5c'
          intensity={3.5}
          distance={7}
          decay={1.6}
        />
      </group>
    </group>
  );
}

function IcedCoffee() {
  return (
    <group position={[0, -0.05, 0.01]}>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.06, 0.045, 0.16, 12]} />
        <meshStandardMaterial
          color='#d9e4ea'
          transparent
          opacity={0.55}
          roughness={0.1}
        />
      </mesh>
      <mesh position={[0, -0.01, 0]}>
        <cylinderGeometry args={[0.05, 0.04, 0.1, 12]} />
        <meshStandardMaterial color='#7a4a2a' />
      </mesh>
      <mesh position={[0.015, 0.14, 0]} rotation-z={-0.15}>
        <cylinderGeometry args={[0.007, 0.007, 0.16, 5]} />
        <meshStandardMaterial color='#e8483a' />
      </mesh>
    </group>
  );
}
