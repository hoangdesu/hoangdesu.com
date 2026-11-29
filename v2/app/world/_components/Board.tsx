'use client';

import { Text } from '@react-three/drei';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Mesh, MeshStandardMaterial } from 'three';

import type { Entry, Link, Section } from '../content';
import { LACQUER, TileRoof, WOOD } from './parts';
import { FONT, FONT_BOLD } from './Shophouse';
import { BOARD } from './world';

const INK = '#2b1a10';
const RED = '#8e1b1b';
const PAD = 0.22;
const TITLE_BAR = 0.46;

type Props = {
  section: Section;
  position: [number, number, number];
  active: boolean;
};

// Village notice board (bảng tin) holding one section of the portfolio
export default function Board({ section, position, active }: Props) {
  const { width, height } = BOARD;
  const columns = section.entries.length;
  const gap = 0.18;
  const columnWidth = (width - PAD * 2 - gap * (columns - 1)) / columns;
  const top = height / 2 - TITLE_BAR - 0.16;
  const panel = useRef<MeshStandardMaterial>(null);
  const ring = useRef<Mesh>(null);

  useFrame(({ clock }, delta) => {
    const target = active ? 0.55 : 0.12;
    panel.current!.emissiveIntensity +=
      (target - panel.current!.emissiveIntensity) * Math.min(1, delta * 4);
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.5) * 0.06;
    ring.current!.scale.setScalar(active ? 1.15 : pulse);
  });

  return (
    <group position={position}>
      {/* posts and a small tiled roof */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (width / 2 + 0.1), -BOARD.bottom / 2 + 0.25, 0]}
          castShadow
        >
          <boxGeometry args={[0.14, height + BOARD.bottom + 0.5, 0.14]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
      <group position={[0, height / 2 + 0.38, 0]}>
        <TileRoof length={width + 0.7} depth={0.9} rise={0.35} />
      </group>

      <mesh position={[0, 0, -0.07]} castShadow>
        <boxGeometry args={[width + 0.16, height + 0.16, 0.08]} />
        <meshStandardMaterial color={LACQUER} roughness={0.45} />
      </mesh>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          ref={panel}
          color='#eadcb8'
          emissive='#ffe2a8'
          emissiveIntensity={0.12}
          roughness={1}
        />
      </mesh>

      <mesh position={[0, height / 2 - TITLE_BAR / 2, 0.008]}>
        <planeGeometry args={[width, TITLE_BAR]} />
        <meshStandardMaterial color={RED} roughness={0.6} />
      </mesh>
      <Text
        depthOffset={-2}
        font={FONT_BOLD}
        fontSize={0.24}
        color='#f6cf6a'
        anchorX='left'
        anchorY='middle'
        position={[-width / 2 + PAD, height / 2 - TITLE_BAR / 2, 0.016]}
      >
        {section.vi}
      </Text>
      <Text
        depthOffset={-2}
        font={FONT}
        fontSize={0.1}
        color='#ffe9c4'
        anchorX='right'
        anchorY='middle'
        maxWidth={width * 0.55}
        textAlign='right'
        position={[width / 2 - PAD, height / 2 - TITLE_BAR / 2, 0.016]}
      >
        {`${section.en.toUpperCase()}\n${section.tagline}`}
      </Text>

      {section.entries.map((entry, i) => (
        <Column
          key={entry.title}
          entry={entry}
          width={columnWidth}
          position={[-width / 2 + PAD + i * (columnWidth + gap), top, 0.016]}
        />
      ))}

      {section.draft && (
        <Text
          depthOffset={-2}
          font={FONT_BOLD}
          fontSize={0.075}
          color={RED}
          anchorX='right'
          anchorY='bottom'
          position={[width / 2 - PAD, -height / 2 + 0.12, 0.016]}
        >
          DRAFT · content coming soon
        </Text>
      )}

      {/* glowing ring on the ground marks where to stand to read */}
      <mesh
        ref={ring}
        position={[0, -position[1] + 0.03, 1.6]}
        rotation-x={-Math.PI / 2}
      >
        <ringGeometry args={[0.55, 0.68, 40]} />
        <meshBasicMaterial
          color={active ? '#ffd36a' : '#ff9d4d'}
          transparent
          opacity={active ? 0.95 : 0.55}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

type Measured = { heading: number; meta: number; body: number };

export function Column({
  entry,
  width,
  position,
}: {
  entry: Entry;
  width: number;
  position: [number, number, number];
}) {
  const [measured, setMeasured] = useState<Measured>({
    heading: 0.14,
    meta: 0,
    body: 0,
  });
  const measure =
    (key: keyof Measured) =>
    (mesh: { textRenderInfo?: { blockBounds: number[] } }) => {
      const bounds = mesh.textRenderInfo?.blockBounds;
      if (!bounds) return;
      const value = bounds[3] - bounds[1];
      setMeasured((m) =>
        Math.abs(m[key] - value) > 0.001 ? { ...m, [key]: value } : m,
      );
    };

  const metaY = -measured.heading - 0.03;
  const bodyY = metaY - (entry.meta ? measured.meta + 0.06 : 0);
  const linksY = bodyY - (entry.points ? measured.body + 0.08 : 0);

  return (
    <group position={position}>
      <Text
        depthOffset={-2}
        font={FONT_BOLD}
        fontSize={0.12}
        color={INK}
        anchorX='left'
        anchorY='top'
        maxWidth={width}
        onSync={measure('heading')}
      >
        {entry.title}
      </Text>
      {entry.meta && (
        <Text
          depthOffset={-2}
          font={FONT}
          fontSize={0.068}
          color='#7a5a3a'
          anchorX='left'
          anchorY='top'
          maxWidth={width}
          lineHeight={1.3}
          position={[0, metaY, 0]}
          onSync={measure('meta')}
        >
          {entry.meta}
        </Text>
      )}
      {entry.points && (
        <Text
          depthOffset={-2}
          font={FONT}
          fontSize={0.072}
          color={INK}
          anchorX='left'
          anchorY='top'
          maxWidth={width}
          lineHeight={1.4}
          position={[0, bodyY, 0]}
          onSync={measure('body')}
        >
          {entry.points.map((point) => `• ${point}`).join('\n')}
        </Text>
      )}
      {entry.links?.map((link, i) => (
        <LinkText
          key={link.href}
          link={link}
          position={[0, linksY - i * 0.15, 0]}
        />
      ))}
    </group>
  );
}

function LinkText({
  link,
  position,
}: {
  link: Link;
  position: [number, number, number];
}) {
  const [hovered, setHovered] = useState(false);

  const open = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // ignore the click that ends a camera drag
    if (e.delta > 6) return;
    window.open(link.href, '_blank', 'noopener');
  };

  return (
    <Text
      depthOffset={-2}
      font={FONT_BOLD}
      fontSize={0.085}
      color={hovered ? '#d4362c' : RED}
      anchorX='left'
      anchorY='top'
      position={position}
      onClick={open}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = '';
      }}
    >
      {`› ${link.label}`}
    </Text>
  );
}
