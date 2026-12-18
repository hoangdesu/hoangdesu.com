'use client';

import { useAnimations, useGLTF } from '@react-three/drei';
import { createPortal } from '@react-three/fiber';
import {
  type ReactNode,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  type AnimationAction,
  Box3,
  DoubleSide,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

// "Man" by Quaternius, CC0 (see public/models/CREDITS.md)
export const AVATAR_MODEL = '/models/man.glb';
const HEIGHT = 1.75;
const CLIPS = {
  idle: 'HumanArmature|Man_Idle',
  walk: 'HumanArmature|Man_Walk',
  run: 'HumanArmature|Man_Run',
  jump: 'HumanArmature|Man_Jump',
};
type Clip = keyof typeof CLIPS;
// seconds to blend from one clip into the next
const FADE = 0.15;

export type AvatarHandle = {
  update: (speed: number, grounded: boolean) => void;
};

type Props = { shirt: string; hat: ReactNode; hand: ReactNode };

// Pins `child` (built in metres, upright) to a bone, at the bone's bind pose
function pin(
  root: Object3D,
  bone: Object3D,
  at: Vector3,
  metresPerUnit: number,
) {
  const holder = new Group();
  const inverse = new Matrix4().copy(bone.matrixWorld).invert();
  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  holder.position.copy(at.clone().applyMatrix4(inverse));
  const boneQuat = new Quaternion();
  const boneScale = new Vector3();
  new Matrix4()
    .multiplyMatrices(rootInverse, bone.matrixWorld)
    .decompose(new Vector3(), boneQuat, boneScale);
  holder.quaternion.copy(boneQuat.invert());
  holder.scale.setScalar(1 / (metresPerUnit * boneScale.x));
  bone.add(holder);
  return holder;
}

export const Avatar = forwardRef<AvatarHandle, Props>(function Avatar(
  { shirt, hat, hand },
  ref,
) {
  const { scene, animations } = useGLTF(AVATAR_MODEL);
  const holder = useRef<Group>(null);

  const model = useMemo(() => {
    const root = clone(scene);
    root.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      const mesh = o as Mesh;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const recolour = (m: Material) => {
        const copy = (m as MeshStandardMaterial).clone();
        if (copy.name === 'Shirt') copy.color.set(shirt);
        if (copy.name === 'Pants') copy.color.set('#2a2d3d');
        copy.roughness = 0.8;
        return copy;
      };
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(recolour)
        : recolour(mesh.material);
    });
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(root);
    const metresPerUnit = HEIGHT / (box.max.y - box.min.y);
    return { root, metresPerUnit, floor: -box.min.y * metresPerUnit };
  }, [scene, shirt]);

  // the nón lá on the head and the prop in the right hand ride on their bones
  const slots = useMemo(() => {
    const { root, metresPerUnit } = model;
    const headTop = root.getObjectByName('Head_end');
    // the glTF loader drops the dots from bone names (Palm.R -> PalmR)
    const palm = root.getObjectByName('PalmR');
    if (!headTop || !palm) return null;
    const top = new Vector3().setFromMatrixPosition(headTop.matrixWorld);
    const hand = new Vector3().setFromMatrixPosition(palm.matrixWorld);
    return {
      hat: pin(root, headTop, top, metresPerUnit),
      hand: pin(root, palm, hand, metresPerUnit),
    };
  }, [model]);

  const { actions } = useAnimations(animations, holder);
  const current = useRef<Clip | null>(null);

  const play = (clip: Clip, speed: number) => {
    const action = actions[CLIPS[clip]] as AnimationAction | null | undefined;
    if (!action) return;
    if (current.current !== clip) {
      const previous = current.current && actions[CLIPS[current.current]];
      action.reset().fadeIn(FADE).play();
      previous?.fadeOut(FADE);
      current.current = clip;
    }
    action.timeScale = speed;
  };

  useEffect(() => {
    play('idle', 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions]);

  useImperativeHandle(ref, () => ({
    update: (speed, grounded) => {
      if (!grounded) play('jump', 1.2);
      // a little either side of the switch, so a speed right on it doesn't
      // flick between walking and running (each flick restarts the stride)
      else if (speed > (current.current === 'run' ? 5.6 : 6.4)) play('run', speed / 7.5);
      else if (speed > 0.3) play('walk', Math.min(2.2, speed / 2.6));
      else play('idle', 1);
    },
  }));

  return (
    <group position-y={model.floor}>
      <group ref={holder} scale={model.metresPerUnit}>
        <primitive object={model.root} />
      </group>
      {slots && createPortal(hat, slots.hat)}
      {slots && createPortal(hand, slots.hand)}
    </group>
  );
});

export function ConicalHat() {
  return (
    <mesh position={[0, 0.05, 0]} rotation-x={-0.08} castShadow>
      <coneGeometry args={[0.38, 0.24, 32, 1, true]} />
      <meshStandardMaterial
        color='#f2dfa8'
        emissive='#5a4520'
        emissiveIntensity={0.4}
        roughness={0.9}
        side={DoubleSide}
      />
    </mesh>
  );
}

useGLTF.preload(AVATAR_MODEL);
