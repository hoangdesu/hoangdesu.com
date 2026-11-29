'use client';

import { useMemo } from 'react';
import { QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { sections } from '../content';
import Board from './Board';
import { LANTERN_COLORS, LanternField, type LanternSpec, WOOD } from './parts';
import { seeded } from './random';
import {
  Boats,
  CoveredBridge,
  FarShore,
  FlowerLanterns,
  Ground,
  Sky,
  Trees,
} from './Scenery';
import Shophouse, { houseLanterns } from './Shophouse';
import { BANK_Z, FACADE_Z, HOUSES, PLACES, POLES, WATER_Y } from './world';

export const FOG = '#1b1838';

const POLE_TOP = 3.7;

type Span = { from: Vector3; to: Vector3; sag: number; count: number };

// Lantern strings between the poles along the river bank
function spans(): Span[] {
  const result: Span[] = [];
  POLES.forEach((x, i) => {
    const pole = new Vector3(x, POLE_TOP, BANK_Z - 0.6);
    if (i < POLES.length - 1) {
      result.push({
        from: pole,
        to: new Vector3(POLES[i + 1], POLE_TOP, BANK_Z - 0.6),
        sag: 0.7,
        count: 4,
      });
    }
  });
  return result;
}

function curve({ from, to, sag }: Span) {
  const control = from
    .clone()
    .lerp(to, 0.5)
    .add(new Vector3(0, -2 * sag, 0));
  return new QuadraticBezierCurve3(from, control, to);
}

function StreetLanterns() {
  const { wires, lanterns } = useMemo(() => {
    const rand = seeded(17);
    const all = spans();
    const lanterns: LanternSpec[] = all.flatMap((span) => {
      const c = curve(span);
      return Array.from({ length: span.count }, (_, i) => {
        const p = c.getPoint((i + 1) / (span.count + 1));
        return {
          position: [p.x, p.y, p.z] as [number, number, number],
          color: LANTERN_COLORS[Math.floor(rand() * LANTERN_COLORS.length)],
          shape: Math.floor(rand() * 3) as 0 | 1 | 2,
          size: 0.8,
        };
      });
    });
    const wires = mergeGeometries(
      all.map((span) => new TubeGeometry(curve(span), 20, 0.012, 4, false)),
    );
    return { wires, lanterns };
  }, []);

  return (
    <>
      {POLES.map((x) => (
        <mesh key={x} position={[x, POLE_TOP / 2, BANK_Z - 0.6]} castShadow>
          <cylinderGeometry args={[0.07, 0.1, POLE_TOP, 6]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
      <mesh geometry={wires}>
        <meshBasicMaterial color='#140c06' />
      </mesh>
      <LanternField items={lanterns} waterY={WATER_Y} />
    </>
  );
}

export default function Town({ zone }: { zone: string | null }) {
  const houseLanternList = useMemo(() => HOUSES.flatMap(houseLanterns), []);

  return (
    <>
      <fog attach='fog' args={[FOG, 40, 120]} />
      <hemisphereLight args={['#6a6cc0', '#5a3a20', 1.1]} />
      {/* warm wash from the lantern-lit river side, so the yellow facades glow */}
      <directionalLight
        position={[10, 6, 30]}
        color='#ffae6a'
        intensity={0.6}
      />
      {PLACES.map((place) => (
        <pointLight
          key={place.id}
          position={[place.houseX, 2.4, FACADE_Z + 1.8]}
          color='#ff9a4a'
          intensity={14}
          distance={12}
          decay={1.5}
        />
      ))}

      <Sky />
      <Ground />
      <FarShore />
      <Boats />
      <FlowerLanterns />
      <CoveredBridge />
      <Trees />

      {HOUSES.map((spec) => (
        <Shophouse key={spec.x} spec={spec} />
      ))}
      <LanternField items={houseLanternList} waterY={WATER_Y} />
      <StreetLanterns />

      {PLACES.map((place) => (
        <Board
          key={place.id}
          section={sections.find((s) => s.id === place.id)!}
          position={place.board}
          active={zone === place.id}
        />
      ))}
    </>
  );
}
