'use client';

// Downloaded models turned into plain, instancing-friendly geometry.
// Credits: public/models/CREDITS.md

import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import {
  AnimationMixer,
  Box3,
  type BufferGeometry,
  Matrix4,
  type Material,
  type Mesh,
  MeshStandardMaterial,
  type SkinnedMesh,
  Vector3,
} from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { AVATAR_MODEL } from '../../world/_components/Avatar';

// "Vespa" by Jasmine Roberts, CC BY 3.0
export const SCOOTER_MODEL = '/models/vespa.glb';
const SCOOTER_LENGTH = 1.85;

export type Part = {
  geometry: BufferGeometry;
  material: Material;
  // takes the per-instance colour (body panels, shirts)
  tint: boolean;
};

// Scooter facing +z, wheels on y = 0, centred on the origin
export function useScooter(): Part[] {
  const { scene } = useGLTF(SCOOTER_MODEL);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const scale = SCOOTER_LENGTH / size.z;
    const fit = new Matrix4()
      .makeRotationY(Math.PI)
      .multiply(new Matrix4().makeScale(scale, scale, scale))
      .multiply(
        new Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z),
      );
    const parts: Part[] = [];
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry
        .clone()
        .applyMatrix4(mesh.matrixWorld)
        .applyMatrix4(fit);
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((source) => {
        const material = (source as MeshStandardMaterial).clone();
        // the light grey body panels get each scooter's own colour
        const body = material.name === 'Material.001';
        if (body) material.color.set('#ffffff');
        material.roughness = body ? 0.35 : 0.6;
        material.metalness = body ? 0.3 : 0.2;
        parts.push({ geometry, material, tint: body });
      });
    });
    return parts;
  }, [scene]);
}

// The avatar model frozen in its sitting pose, scaled and placed on a scooter seat
export function useRider(): { parts: Part[]; head: Vector3 } {
  const { scene, animations } = useGLTF(AVATAR_MODEL);
  return useMemo(() => {
    const root = clone(scene);
    root.updateMatrixWorld(true);
    const standing = new Box3().setFromObject(root);
    const scale = 1.7 / (standing.max.y - standing.min.y);

    const mixer = new AnimationMixer(root);
    const clip = animations.find((a) => a.name.endsWith('Man_Sitting'));
    if (clip) {
      mixer.clipAction(clip).play();
      mixer.setTime(clip.duration * 0.95);
    }
    root.updateMatrixWorld(true);

    const posed: {
      geometry: BufferGeometry;
      material: Material;
      name: string;
    }[] = [];
    const vertex = new Vector3();
    root.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const geometry = mesh.geometry.clone();
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(position, i);
        mesh.applyBoneTransform(i, vertex);
        vertex.applyMatrix4(mesh.matrixWorld);
        position.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      for (const name of ['skinIndex', 'skinWeight'])
        geometry.deleteAttribute(name);
      const material = (mesh.material as MeshStandardMaterial).clone();
      posed.push({ geometry, material, name: material.name });
    });

    // sit on the seat: hips over the middle of the scooter, a little back
    const all = new Box3();
    posed.forEach(({ geometry }) => {
      geometry.computeBoundingBox();
      all.union(geometry.boundingBox!);
    });
    const centre = all.getCenter(new Vector3());
    const fit = new Matrix4()
      .makeTranslation(0, 0.32, -0.18)
      .multiply(new Matrix4().makeScale(scale, scale, scale))
      .multiply(
        new Matrix4().makeTranslation(-centre.x, -all.min.y, -centre.z),
      );

    const headBone = root.getObjectByName('Head_end');
    const head = headBone
      ? new Vector3()
          .setFromMatrixPosition(headBone.matrixWorld)
          .applyMatrix4(fit)
      : new Vector3(0, 1.5, -0.2);

    const parts = posed.map(({ geometry, material, name }) => {
      geometry.applyMatrix4(fit);
      geometry.computeVertexNormals();
      const shirt = name === 'Shirt';
      if (shirt) (material as MeshStandardMaterial).color.set('#ffffff');
      return { geometry, material, tint: shirt };
    });
    return { parts, head };
  }, [scene, animations]);
}

useGLTF.preload(SCOOTER_MODEL);
