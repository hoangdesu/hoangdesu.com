'use client';

import { Text } from '@react-three/drei';
import { useMemo } from 'react';
import { DoubleSide } from 'three';

import { Column } from '../../world/_components/Board';
import { FONT, FONT_BOLD } from '../../world/_components/Shophouse';
import { getTextures } from '../../world/_components/textures';
import { sections } from '../../world/content';
import { DECOR, type Decor, type Landmark, PANEL, PANELS } from './level';
import { getPaint } from './paint';

const WALL_HEIGHT = 5;
const TEXT_SCALE = 1.65;

type Theme = {
  floor: string;
  floorMap?: 'granite' | 'wood' | 'tiles';
  floorRoughness?: number;
  wall: string;
  frame: string;
  accent: string;
  light: string;
};

const THEMES: Record<string, Theme> = {
  about: {
    floor: '#d8c4a0',
    floorMap: 'granite',
    wall: '#efe2c4',
    frame: '#5a3a22',
    accent: '#b3261e',
    light: '#ffd9a0',
  },
  projects: {
    floor: '#b9875a',
    floorMap: 'wood',
    wall: '#f1e1c6',
    frame: '#3d2416',
    accent: '#e76f51',
    light: '#ffcf8a',
  },
  experience: {
    floor: '#2d3138',
    floorRoughness: 0.15,
    wall: '#dfe3e8',
    frame: '#1f2a44',
    accent: '#3d6f96',
    light: '#e8f1ff',
  },
  contact: {
    floor: '#ffffff',
    floorMap: 'tiles',
    wall: '#e9c46a',
    frame: '#3f5a40',
    accent: '#5a3a20',
    light: '#ffe2b0',
  },
  students: {
    floor: '#d8cfbf',
    wall: '#e8dcc8',
    frame: '#2f5a3c',
    accent: '#2f5a3c',
    light: '#fff1d0',
  },
  testimonials: {
    floor: '#7a1f2b',
    wall: '#f4ecdc',
    frame: '#8a6a2a',
    accent: '#a5122a',
    light: '#ffe9b8',
  },
};

export function Interior({ landmark }: { landmark: Landmark }) {
  const section = sections.find((s) => s.id === landmark.id)!;
  const theme = THEMES[landmark.id];
  const { width: w, depth: d } = landmark.room;
  const outdoors = landmark.id === 'students';
  const textures = getTextures();
  const paint = getPaint();

  const floorMap = useMemo(() => {
    if (!theme.floorMap) return undefined;
    const source =
      theme.floorMap === 'wood'
        ? textures.wood
        : theme.floorMap === 'tiles'
          ? paint.tiles
          : paint.granite;
    const t = source.clone();
    t.repeat.set(w / 3, d / 3);
    t.needsUpdate = true;
    return t;
  }, [theme, textures, paint, w, d]);

  const panels = PANELS.filter((p) => p.landmark === landmark);

  return (
    <group>
      {!outdoors && (
        <>
          <mesh
            position={[0, 0.13, -d / 2]}
            rotation-x={-Math.PI / 2}
            receiveShadow
          >
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial
              map={floorMap}
              color={theme.floor}
              roughness={theme.floorRoughness ?? 0.8}
              metalness={theme.floorRoughness ? 0.2 : 0}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (w / 2 + 0.15), WALL_HEIGHT / 2, -d / 2]}
              receiveShadow
            >
              <boxGeometry args={[0.3, WALL_HEIGHT, d]} />
              <meshStandardMaterial map={textures.wall} color={theme.wall} />
            </mesh>
          ))}
          {/* a dark skirting band and a cornice tie the room together */}
          {[0.35, WALL_HEIGHT - 0.2].map((y) => (
            <mesh key={y} position={[0, y, -d + 0.02]}>
              <boxGeometry args={[w, y < 1 ? 0.7 : 0.3, 0.04]} />
              <meshStandardMaterial color={theme.frame} />
            </mesh>
          ))}
        </>
      )}
      <mesh position={[0, WALL_HEIGHT / 2, -d - 0.15]} receiveShadow>
        <boxGeometry args={[w + 0.6, WALL_HEIGHT, 0.3]} />
        <meshStandardMaterial map={textures.wall} color={theme.wall} />
      </mesh>

      <group position={[0, WALL_HEIGHT - 0.85, -d + 0.06]}>
        <Text
          font={FONT}
          fontSize={0.2}
          color='#3a2a20'
          anchorX='center'
          anchorY='bottom'
          position={[0, 0.66, 0]}
        >
          {`${landmark.name}`}
        </Text>
        <Text
          font={FONT_BOLD}
          fontSize={0.55}
          color={theme.accent}
          anchorX='center'
          anchorY='bottom'
          position={[0, 0, 0]}
        >
          {section.vi}
        </Text>
        <Text
          font={FONT}
          fontSize={0.2}
          color='#3a2a20'
          anchorX='center'
          anchorY='top'
          position={[0, -0.04, 0]}
        >
          {`${section.en.toUpperCase()} · ${section.tagline}`}
        </Text>
      </group>

      {panels.map((panel) => {
        const entry = section.entries[panel.entry];
        const rotation = Math.atan2(panel.normal[0], panel.normal[1]);
        return (
          <group
            key={panel.id}
            position={[panel.position[0], PANEL.y, panel.position[1]]}
            rotation-y={rotation}
          >
            <mesh position={[0, 0, 0.03]} castShadow>
              <boxGeometry
                args={[PANEL.width + 0.18, PANEL.height + 0.18, 0.06]}
              />
              <meshStandardMaterial color={theme.frame} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0, 0.065]}>
              <planeGeometry args={[PANEL.width, PANEL.height]} />
              <meshStandardMaterial
                color='#fbf4e6'
                emissive='#fff4e0'
                emissiveIntensity={0.25}
                roughness={1}
              />
            </mesh>
            <mesh position={[0, PANEL.height / 2 - 0.06, 0.07]}>
              <planeGeometry args={[PANEL.width, 0.12]} />
              <meshBasicMaterial color={theme.accent} />
            </mesh>
            <group
              position={[
                -PANEL.width / 2 + 0.2,
                PANEL.height / 2 - 0.25,
                0.075,
              ]}
              scale={TEXT_SCALE}
            >
              <Column
                entry={entry}
                width={(PANEL.width - 0.4) / TEXT_SCALE}
                position={[0, 0, 0]}
              />
            </group>
          </group>
        );
      })}

      {(DECOR[landmark.id] ?? []).map((decor, i) => (
        <Furniture key={i} decor={decor} theme={theme} />
      ))}
      <pointLight
        position={[0, WALL_HEIGHT - 0.6, -d / 2]}
        color={theme.light}
        intensity={14}
        distance={20}
        decay={1.4}
      />
    </group>
  );
}

const FRUIT = [
  '#ff6b35',
  '#ffd23f',
  '#3bb273',
  '#e63946',
  '#f4a261',
  '#9b5de5',
];

function Furniture({ decor, theme }: { decor: Decor; theme: Theme }) {
  const [x, z] = decor.at;
  const textures = getTextures();

  switch (decor.kind) {
    case 'stall':
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[2, 0.9, 1.2]} />
            <meshStandardMaterial map={textures.wood} color='#8a5a3a' />
          </mesh>
          {Array.from({ length: 12 }, (_, i) => (
            <mesh
              key={i}
              position={[
                -0.8 + (i % 6) * 0.32,
                0.98,
                -0.25 + Math.floor(i / 6) * 0.45,
              ]}
            >
              <sphereGeometry args={[0.13, 12, 10]} />
              <meshStandardMaterial
                color={FRUIT[(i + Math.round(x)) % FRUIT.length]}
                roughness={0.5}
              />
            </mesh>
          ))}
          {[-0.95, 0.95].map((px) => (
            <mesh key={px} position={[px, 1.4, -0.55]}>
              <cylinderGeometry args={[0.04, 0.04, 2.8, 6]} />
              <meshStandardMaterial color='#6b4a30' />
            </mesh>
          ))}
          <mesh position={[0, 2.7, -0.1]} rotation-x={0.25} castShadow>
            <boxGeometry args={[2.3, 0.05, 1.5]} />
            <meshStandardMaterial
              color={FRUIT[Math.abs(Math.round(x + z)) % FRUIT.length]}
              roughness={0.9}
            />
          </mesh>
        </group>
      );
    case 'table':
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.55, 0.55, 0.05, 24]} />
            <meshStandardMaterial color='#f1e7d6' roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.05, 0.08, 0.7, 8]} />
            <meshStandardMaterial
              color='#333'
              metalness={0.6}
              roughness={0.3}
            />
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2 + 0.4;
            return (
              <mesh
                key={i}
                position={[Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85]}
                castShadow
              >
                <cylinderGeometry args={[0.17, 0.21, 0.44, 12]} />
                <meshStandardMaterial
                  color={i % 2 ? '#d62828' : '#1d6fd6'}
                  roughness={0.5}
                />
              </mesh>
            );
          })}
          <mesh position={[0.15, 0.82, 0.1]}>
            <cylinderGeometry args={[0.05, 0.04, 0.17, 12]} />
            <meshStandardMaterial color='#7a4a2a' />
          </mesh>
        </group>
      );
    case 'desk':
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[3.2, 1.1, 0.9]} />
            <meshStandardMaterial color='#f4f6f8' roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <boxGeometry args={[3.3, 0.05, 1]} />
            <meshStandardMaterial
              color={theme.accent}
              metalness={0.4}
              roughness={0.3}
            />
          </mesh>
          <Text
            font={FONT_BOLD}
            fontSize={0.22}
            color={theme.accent}
            position={[0, 0.6, 0.46]}
            anchorX='center'
            anchorY='middle'
          >
            RECEPTION
          </Text>
        </group>
      );
    case 'plant':
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.24, 0.6, 16]} />
            <meshStandardMaterial color='#e8e2d6' roughness={0.6} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              position={[
                Math.sin(i * 2.1) * 0.12,
                0.95 + i * 0.32,
                Math.cos(i * 2.1) * 0.12,
              ]}
              castShadow
            >
              <icosahedronGeometry args={[0.38 - i * 0.07, 2]} />
              <meshStandardMaterial
                color={i ? '#3f7a3a' : '#2f6a30'}
                roughness={0.9}
              />
            </mesh>
          ))}
        </group>
      );
    case 'booth':
      // the wooden telephone booths of the Saigon post office
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 1.2, 0]} castShadow>
            <boxGeometry args={[1, 2.4, 1]} />
            <meshStandardMaterial map={textures.wood} color='#7a4a2a' />
          </mesh>
          <mesh position={[0, 2.4, 0]} rotation-x={-Math.PI / 2}>
            <cylinderGeometry
              args={[0.5, 0.5, 1, 20, 1, false, -Math.PI / 2, Math.PI]}
            />
            <meshStandardMaterial color='#5a3420' side={DoubleSide} />
          </mesh>
          <mesh position={[0, 1.3, 0.51]}>
            <planeGeometry args={[0.6, 1.4]} />
            <meshStandardMaterial
              color='#c8dce0'
              metalness={0.3}
              roughness={0.15}
            />
          </mesh>
        </group>
      );
    case 'bench':
      return (
        <group position={[x, 0.12, z]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[2.6, 0.1, 0.6]} />
            <meshStandardMaterial map={textures.wood} color='#9a6a40' />
          </mesh>
          {[-1.1, 1.1].map((px) => (
            <mesh key={px} position={[px, 0.22, 0]}>
              <boxGeometry args={[0.1, 0.45, 0.5]} />
              <meshStandardMaterial color='#333' metalness={0.5} />
            </mesh>
          ))}
        </group>
      );
    case 'seats':
      return (
        <group position={[x, 0.12, z]}>
          {[0, 1].map((row) =>
            [0, 1, 2, 3].map((i) => (
              <group
                key={`${row}${i}`}
                position={[-1.2 + i * 0.8, 0, -0.5 + row * 1]}
              >
                <mesh position={[0, 0.25, 0]} castShadow>
                  <boxGeometry args={[0.65, 0.5, 0.6]} />
                  <meshStandardMaterial color='#a5122a' roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.75, 0.27]}>
                  <boxGeometry args={[0.65, 0.6, 0.1]} />
                  <meshStandardMaterial color='#8a0f22' roughness={0.8} />
                </mesh>
              </group>
            )),
          )}
        </group>
      );
  }
}
