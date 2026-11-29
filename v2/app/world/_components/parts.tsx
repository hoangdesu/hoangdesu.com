'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { getTextures } from './textures';
import { WATER_Y } from './world';

export { seeded } from './random';

export const WOOD = '#3d2416';
export const LACQUER = '#5b1f16';
export const LANTERN_COLORS = [
  '#ff3b2f',
  '#ff7a1a',
  '#ffc93c',
  '#ff4f9a',
  '#c63dff',
];

// --- Yin-yang tile roofs -------------------------------------------------

const TILE = 0.26;

// Corrugated plane: rows of half-round tiles running down the slope
function tileSlope(length: number, slope: number) {
  const geometry = new PlaneGeometry(
    length,
    slope,
    Math.ceil(length / TILE) * 4,
    2,
  );
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    position.setZ(i, 0.055 * Math.abs(Math.sin((Math.PI * x) / TILE)));
    uv.setXY(i, uv.getX(i) * length, uv.getY(i) * slope);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function RoofMaterial({ color = '#ffffff' }: { color?: string }) {
  return (
    <meshStandardMaterial
      map={getTextures().roof}
      color={color}
      roughness={0.9}
      side={DoubleSide}
    />
  );
}

type RoofProps = {
  length: number;
  depth: number;
  rise: number;
  color?: string;
  gable?: string;
};

// Gable roof with the ridge along x and eaves at y = 0, z = ±depth / 2
export function TileRoof({ length, depth, rise, color, gable }: RoofProps) {
  const half = depth / 2;
  const angle = Math.atan2(rise, half);
  const slope = useMemo(
    () => tileSlope(length, Math.hypot(half, rise)),
    [length, half, rise],
  );
  const gableGeometry = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-half + 0.3, 0);
    shape.lineTo(half - 0.3, 0);
    shape.lineTo(0, rise - 0.2);
    shape.closePath();
    const g = new ExtrudeGeometry(shape, {
      depth: length - 0.7,
      bevelEnabled: false,
    });
    g.translate(0, 0, -(length - 0.7) / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [length, half, rise]);

  return (
    <group>
      {[0, Math.PI].map((ry) => (
        <group key={ry} rotation-y={ry}>
          <mesh
            geometry={slope}
            position={[0, rise / 2, half / 2]}
            rotation-x={angle - Math.PI / 2}
            castShadow
            receiveShadow
          >
            <RoofMaterial color={color} />
          </mesh>
          <mesh position={[0, -0.02, half]}>
            <boxGeometry args={[length, 0.12, 0.06]} />
            <meshStandardMaterial color={WOOD} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, rise + 0.05, 0]} castShadow>
        <boxGeometry args={[length + 0.1, 0.18, 0.32]} />
        <meshStandardMaterial color='#4a3329' roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (length / 2 + 0.12), rise + 0.2, 0]}
          rotation-z={side * -0.7}
        >
          <boxGeometry args={[0.36, 0.14, 0.3]} />
          <meshStandardMaterial color='#4a3329' />
        </mesh>
      ))}
      {gable && (
        <mesh geometry={gableGeometry}>
          <meshStandardMaterial
            map={getTextures().wall}
            color={gable}
            roughness={0.95}
          />
        </mesh>
      )}
    </group>
  );
}

// Single tiled slope (awnings): from the top edge at the origin down to +z
export function TileAwning({
  length,
  run,
  drop,
}: {
  length: number;
  run: number;
  drop: number;
}) {
  const angle = Math.atan2(drop, run);
  const slope = useMemo(
    () => tileSlope(length, Math.hypot(run, drop)),
    [length, run, drop],
  );
  return (
    <group>
      <mesh
        geometry={slope}
        position={[0, -drop / 2, run / 2]}
        rotation-x={angle - Math.PI / 2}
        castShadow
        receiveShadow
      >
        <RoofMaterial />
      </mesh>
      <mesh position={[0, -drop - 0.02, run]}>
        <boxGeometry args={[length, 0.1, 0.06]} />
        <meshStandardMaterial color={WOOD} />
      </mesh>
    </group>
  );
}

// --- Silk lanterns -------------------------------------------------------

export type LanternSpec = {
  position: [number, number, number]; // hang point
  color: string;
  shape: 0 | 1 | 2; // round, diamond, long
  size?: number;
};

const STRING = 0.25;
const PROFILES: { height: number; radius: (t: number) => number }[] = [
  {
    height: 0.42,
    radius: (t) => 0.035 + 0.18 * Math.pow(Math.sin(Math.PI * t), 0.8),
  },
  { height: 0.5, radius: (t) => 0.035 + 0.19 * (1 - Math.abs(2 * t - 1)) },
  {
    height: 0.62,
    radius: (t) => 0.04 + 0.12 * Math.pow(Math.sin(Math.PI * t), 0.6),
  },
];

function lanternGeometries(shape: number) {
  const { height, radius } = PROFILES[shape];
  const points = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    return new Vector2(radius(t), -STRING - height + t * height);
  });
  const segments = 16;
  const body = new LatheGeometry(points, segments);
  // silk ribs and a brighter belly, multiplied with the instance colour
  const colors: number[] = [];
  for (let i = 0; i < body.attributes.position.count; i++) {
    const ring = Math.floor(i / points.length);
    const t = (i % points.length) / (points.length - 1);
    const value =
      (ring % 2 ? 1 : 0.72) * (1 - 0.55 * Math.pow(Math.abs(2 * t - 1), 2));
    colors.push(value, value, value);
  }
  body.setAttribute('color', new Float32BufferAttribute(colors, 3));

  const string = new CylinderGeometry(0.006, 0.006, STRING, 4).translate(
    0,
    -STRING / 2,
    0,
  );
  const top = new CylinderGeometry(0.045, 0.06, 0.05, 8).translate(
    0,
    -STRING - 0.01,
    0,
  );
  const bottom = new CylinderGeometry(0.06, 0.045, 0.05, 8).translate(
    0,
    -STRING - height + 0.01,
    0,
  );
  const tassel = new ConeGeometry(0.03, 0.14, 6)
    .rotateX(Math.PI)
    .translate(0, -STRING - height - 0.08, 0);
  const hardware = mergeGeometries([string, top, bottom, tassel])!;

  return { body, hardware, center: -STRING - height / 2 };
}

function LanternBatch({
  shape,
  items,
}: {
  shape: number;
  items: LanternSpec[];
}) {
  const body = useRef<InstancedMesh>(null);
  const hardware = useRef<InstancedMesh>(null);
  const geometries = useMemo(() => lanternGeometries(shape), [shape]);
  const scratch = useMemo(
    () => ({
      m: new Matrix4(),
      q: new Quaternion(),
      e: new Euler(),
      p: new Vector3(),
      s: new Vector3(),
    }),
    [],
  );

  useLayoutEffect(() => {
    const color = new Color();
    items.forEach((item, i) =>
      body.current!.setColorAt(i, color.set(item.color)),
    );
    body.current!.instanceColor!.needsUpdate = true;
  }, [items]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const { m, q, e, p, s } = scratch;
    items.forEach((item, i) => {
      const phase = item.position[0] * 1.7 + item.position[2];
      e.set(
        Math.sin(t * 1.1 + phase) * 0.05,
        0,
        Math.sin(t * 1.4 + phase) * 0.08,
      );
      q.setFromEuler(e);
      p.fromArray(item.position);
      s.setScalar(item.size ?? 1);
      m.compose(p, q, s);
      body.current!.setMatrixAt(i, m);
      hardware.current!.setMatrixAt(i, m);
    });
    body.current!.instanceMatrix.needsUpdate = true;
    hardware.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh
        ref={body}
        args={[geometries.body, undefined, items.length]}
        frustumCulled={false}
      >
        <meshBasicMaterial vertexColors toneMapped={false} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh
        ref={hardware}
        args={[geometries.hardware, undefined, items.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial color='#b08a3a' roughness={0.6} />
      </instancedMesh>
    </>
  );
}

export function lanternCenter(item: LanternSpec): [number, number, number] {
  const { height } = PROFILES[item.shape];
  const [x, y, z] = item.position;
  return [x, y - (STRING + height / 2) * (item.size ?? 1), z];
}

export function LanternField({
  items,
  waterY,
}: {
  items: LanternSpec[];
  waterY: number;
}) {
  const batches = useMemo(
    () =>
      [0, 1, 2].map((shape) => items.filter((item) => item.shape === shape)),
    [items],
  );
  const glows = useMemo(
    () =>
      items.map((item) => ({
        position: lanternCenter(item),
        color: item.color,
        size: (item.size ?? 1) * 1.3,
      })),
    [items],
  );

  return (
    <>
      {batches.map(
        (batch, shape) =>
          batch.length > 0 && (
            <LanternBatch key={shape} shape={shape} items={batch} />
          ),
      )}
      <Glows items={glows} waterY={waterY} />
    </>
  );
}

// --- Glow sprites ----------------------------------------------------------

export type GlowSpec = {
  position: [number, number, number];
  color: string;
  size: number;
};

const glowVertex = /* glsl */ `
  attribute float size;
  attribute float phase;
  attribute vec3 color;
  uniform float uTime;
  uniform float uScale;
  uniform float uReflect;
  uniform float uSurface;
  varying vec3 vColor;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec3 ray = world.xyz - cameraPosition;
    float dist = length(ray);
    // reflections sit below the water: slide them up the view ray onto the
    // surface so they keep their screen position but are not hidden by it
    if (uReflect > 0.5 && ray.y < 0.0) {
      world.xyz = cameraPosition + ray * ((uSurface - cameraPosition.y) / ray.y);
    }
    vec4 view = viewMatrix * world;
    if (view.z > -0.1) {
      // behind the camera
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    float flicker = 0.85 + 0.15 * sin(uTime * 3.0 + phase) * sin(uTime * 1.7 + phase * 2.0);
    vColor = color * flicker * smoothstep(80.0, 25.0, dist);
    gl_PointSize = size * uScale / dist;
    gl_Position = projectionMatrix * view;
  }
`;

const glowFragment = /* glsl */ `
  uniform float uStretch;
  uniform float uIntensity;
  uniform float uTime;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    p.x *= uStretch;
    float d = length(p);
    float a = pow(max(0.0, 1.0 - d), 1.8);
    if (uStretch > 1.0) a *= 0.55 + 0.45 * sin(p.y * 18.0 - uTime * 3.0);
    gl_FragColor = vec4(vColor * a * uIntensity, 1.0);
  }
`;

export function glowMaterial(
  stretch: number,
  intensity: number,
  reflect = false,
  surface = WATER_Y + 0.03,
) {
  return new ShaderMaterial({
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 400 },
      uStretch: { value: stretch },
      uIntensity: { value: intensity },
      uReflect: { value: reflect ? 1 : 0 },
      uSurface: { value: surface },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

export function glowGeometry(items: GlowSpec[], mirrorY?: number) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(items.length * 3);
  const colors = new Float32Array(items.length * 3);
  const sizes = new Float32Array(items.length);
  const phases = new Float32Array(items.length);
  const color = new Color();
  items.forEach(({ position: [x, y, z], color: c, size }, i) => {
    positions.set([x, mirrorY === undefined ? y : 2 * mirrorY - y, z], i * 3);
    color.set(c);
    colors.set([color.r, color.g, color.b], i * 3);
    sizes[i] = mirrorY === undefined ? size : size * 1.6;
    phases[i] = x * 3.1 + z;
  });
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('size', new BufferAttribute(sizes, 1));
  geometry.setAttribute('phase', new BufferAttribute(phases, 1));
  return geometry;
}

// Soft halos around lanterns, plus streaky reflections mirrored under the water
export function Glows({
  items,
  waterY,
  surface,
}: {
  items: GlowSpec[];
  waterY?: number;
  // world height of the water the reflections lie on, if not the Hội An river
  surface?: number;
}) {
  const height = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);
  const halo = useMemo(
    () => ({ geometry: glowGeometry(items), material: glowMaterial(1, 1.5) }),
    [items],
  );
  const reflection = useMemo(
    () =>
      waterY === undefined
        ? null
        : {
            geometry: glowGeometry(items, waterY),
            material: glowMaterial(3.2, 0.9, true, surface),
          },
    [items, waterY, surface],
  );

  useFrame(({ clock }) => {
    for (const material of [halo.material, reflection?.material]) {
      if (!material) continue;
      material.uniforms.uTime.value = clock.elapsedTime;
      material.uniforms.uScale.value = height * dpr * 0.6;
    }
  });

  return (
    <>
      <points
        geometry={halo.geometry}
        material={halo.material}
        frustumCulled={false}
      />
      {reflection && (
        <points
          geometry={reflection.geometry}
          material={reflection.material}
          frustumCulled={false}
        />
      )}
    </>
  );
}
