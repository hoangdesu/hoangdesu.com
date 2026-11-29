'use client';

import { Environment, Lightformer } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useFrame } from '@react-three/fiber';
import { type MutableRefObject, useRef } from 'react';
import type { Group, Vector3 } from 'three';

import { Interior } from './Interiors';
import {
  BenThanhMarket,
  Bitexco,
  BookStreet,
  CafeApartment,
  Cathedral,
  CityHall,
  OperaHouse,
  Placed,
  PostOffice,
  Skyline,
  TubeHouses,
} from './Landmarks';
import { LANDMARKS, type Landmark, roomAt } from './level';
import {
  Fountain,
  Ground,
  HAZE,
  Lamps,
  Markers,
  River,
  Sky,
  StreetFood,
  Trees,
  Wires,
} from './Street';
import Traffic, { ParkedBikes } from './Traffic';

const BUILDINGS: Record<string, () => React.JSX.Element> = {
  about: BenThanhMarket,
  projects: CafeApartment,
  experience: Bitexco,
  contact: PostOffice,
  students: BookStreet,
  testimonials: OperaHouse,
};

// The building and its room: walk through the door and the shell gives way
// to the interior, like the open side of a dollhouse
function Landmark({
  landmark,
  player,
  onWalk,
  onVisit,
}: {
  landmark: Landmark;
  player: MutableRefObject<Vector3>;
  onWalk: (x: number, z: number) => void;
  onVisit: (landmark: Landmark) => void;
}) {
  const Building = BUILDINGS[landmark.id];
  const exterior = useRef<Group>(null);
  const interior = useRef<Group>(null);
  // Đường Sách is an open-air alley: always both
  const outdoors = landmark.id === 'students';

  useFrame(() => {
    const inside = roomAt(player.current.x, player.current.z) === landmark;
    if (exterior.current) exterior.current.visible = outdoors || !inside;
    if (interior.current) interior.current.visible = outdoors || inside;
  });

  const walkInside = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    onWalk(e.point.x, e.point.z);
  };

  return (
    <Placed side={landmark.side} z={landmark.z}>
      <group
        ref={exterior}
        onClick={(e) => {
          if (e.delta > 8) return;
          e.stopPropagation();
          onVisit(landmark);
        }}
      >
        <Building />
      </group>
      <group ref={interior} visible={outdoors} onClick={walkInside}>
        <Interior landmark={landmark} />
      </group>
    </Placed>
  );
}

type Props = {
  zone: string | null;
  walkTo: { x: number; z: number } | null;
  player: MutableRefObject<Vector3>;
  onWalk: (x: number, z: number) => void;
  onVisit: (landmark: Landmark) => void;
};

export default function City({ zone, walkTo, player, onWalk, onVisit }: Props) {
  return (
    <>
      <fog attach='fog' args={[HAZE, 70, 320]} />
      <hemisphereLight args={['#c4d0ff', '#a07050', 1.45]} />
      {/* a tiny generated environment so glass, chrome and paint reflect the sky */}
      <Environment resolution={64} frames={1} environmentIntensity={0.55}>
        <Lightformer
          form='rect'
          intensity={2}
          color='#ffb27a'
          position={[-20, 6, 0]}
          scale={[30, 8, 1]}
        />
        <Lightformer
          form='rect'
          intensity={1.2}
          color='#9fb6ff'
          position={[0, 20, 0]}
          rotation-x={Math.PI / 2}
          scale={[40, 40, 1]}
        />
        <Lightformer
          form='rect'
          intensity={0.6}
          color='#f2c6a0'
          position={[20, 4, 0]}
          scale={[30, 6, 1]}
        />
      </Environment>
      <Sky />

      <Ground onWalk={onWalk} />
      {LANDMARKS.map((landmark) => (
        <Landmark
          key={landmark.id}
          landmark={landmark}
          player={player}
          onWalk={onWalk}
          onVisit={onVisit}
        />
      ))}
      <Placed side='north' z={0}>
        <CityHall />
      </Placed>
      <Placed side='east' z={-44} x={40}>
        <Cathedral />
      </Placed>
      <TubeHouses side='west' from={-66} to={-52} seed={1} />
      <TubeHouses side='west' from={-28} to={-21} seed={2} />
      <TubeHouses side='west' from={-7} to={2} seed={3} />
      <TubeHouses side='west' from={22} to={32} seed={4} />
      <TubeHouses side='east' from={-66} to={-55} seed={5} />
      <TubeHouses side='east' from={-29} to={-19} seed={6} />
      <TubeHouses side='east' from={-13} to={0} seed={7} />
      <TubeHouses side='east' from={20} to={32} seed={8} />

      <Trees />
      <Lamps />
      <Wires />
      <Fountain />
      <StreetFood />
      <ParkedBikes />
      <Traffic player={player} />
      <Markers zone={zone} walkTo={walkTo} />
      <River />
      <Skyline />
    </>
  );
}
