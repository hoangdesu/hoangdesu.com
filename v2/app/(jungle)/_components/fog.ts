// Fog of war. Everything in the jungle is drawn through `fogged()` materials:
// black where nobody has been, dim and grey where you have been, and in full
// colour around you and the other visitors (allies share vision).

import {
  CanvasTexture,
  type Material,
  Vector3,
  Vector4,
} from 'three';

import { HALF, SIZE } from './level';

export const VISION = 16;
export const MAX_VISION = 8;
const RES = 256;
const STORAGE = 'jungle-fog-2';

export const FOG_DARK = '#060d0c';

export const fogUniforms = {
  uFogMap: { value: null as CanvasTexture | null },
  uFogBounds: { value: new Vector4(-HALF, -HALF, SIZE, SIZE) },
  // (x, z, radius) of everyone who can see
  uVision: {
    value: Array.from({ length: MAX_VISION }, () => new Vector3()),
  },
  uVisionCount: { value: 0 },
  uTime: { value: 0 },
  // the player's chest, for cutting a hole in canopies that hide them
  uHero: { value: new Vector3() },
};

export type Fog = {
  canvas: HTMLCanvasElement;
  reveal: (x: number, z: number, radius?: number) => void;
  save: () => void;
};

// The explored area, kept between visits
export function createFog(): Fog {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RES;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  fogUniforms.uFogMap.value = texture;

  try {
    const saved = localStorage.getItem(STORAGE);
    if (saved) {
      const image = new Image();
      image.onload = () => {
        ctx.drawImage(image, 0, 0);
        texture.needsUpdate = true;
      };
      image.src = saved;
    }
  } catch {}

  let dirty = false;
  return {
    canvas,
    reveal(x, z, radius = VISION) {
      const px = ((x + HALF) / SIZE) * RES;
      const pz = ((z + HALF) / SIZE) * RES;
      const r = (radius / SIZE) * RES;
      const gradient = ctx.createRadialGradient(px, pz, r * 0.55, px, pz, r);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, pz, r, 0, Math.PI * 2);
      ctx.fill();
      texture.needsUpdate = true;
      dirty = true;
    },
    save() {
      if (!dirty) return;
      dirty = false;
      try {
        localStorage.setItem(STORAGE, canvas.toDataURL());
      } catch {}
    },
  };
}

export function forgetFog() {
  try {
    localStorage.removeItem(STORAGE);
  } catch {}
}

// Patches a standard material to darken by the fog of war. `sway` bends
// geometry above 1 m in the wind (trees, ferns); `cutout` dithers away
// whatever stands between the camera and the player.
export function fogged<T extends Material>(
  material: T,
  { sway = 0, cutout = false } = {},
): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, fogUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying vec3 vFogWorld;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${
  sway
    ? `{
  vec3 origin = vec3(0.0);
  #ifdef USE_INSTANCING
  origin = instanceMatrix[3].xyz;
  #endif
  float bend = max(0.0, transformed.y - 1.0) * ${sway.toFixed(4)};
  float phase = uTime * 1.4 + origin.x * 0.37 + origin.z * 0.23;
  transformed.x += sin(phase) * bend;
  transformed.z += cos(phase * 0.8) * bend * 0.6;
}`
    : ''
}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 fogWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  fogWorld = instanceMatrix * fogWorld;
  #endif
  vFogWorld = (modelMatrix * fogWorld).xyz;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uFogMap;
uniform vec4 uFogBounds;
uniform vec3 uVision[${MAX_VISION}];
uniform int uVisionCount;
uniform vec3 uHero;
varying vec3 vFogWorld;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
#ifdef FOG_CUTOUT
{
  vec3 toCamera = normalize(cameraPosition - uHero);
  vec3 offset = vFogWorld - uHero;
  float along = dot(offset, toCamera);
  if (along > 0.6 && vFogWorld.y > 0.8) {
    float off = length(offset - toCamera * along);
    float keep = smoothstep(1.5, 2.8, off);
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    if (grain > keep) discard;
  }
}
#endif`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
{
  vec2 fogXZ = vFogWorld.xz;
  vec2 fogUv = (fogXZ - uFogBounds.xy) / uFogBounds.zw;
  float explored = texture2D(uFogMap, clamp(fogUv, 0.0, 1.0)).a;
  if (fogUv.x < 0.0 || fogUv.y < 0.0 || fogUv.x > 1.0 || fogUv.y > 1.0) explored = 0.0;
  float visible = 0.0;
  for (int i = 0; i < ${MAX_VISION}; i++) {
    if (i >= uVisionCount) break;
    float d = distance(fogXZ, uVision[i].xy);
    visible = max(visible, 1.0 - smoothstep(uVision[i].z * 0.7, uVision[i].z, d));
  }
  vec3 colour = gl_FragColor.rgb;
  vec3 grey = vec3(dot(colour, vec3(0.299, 0.587, 0.114)));
  vec3 remembered = mix(grey, colour, 0.35) * vec3(0.38, 0.44, 0.46);
  vec3 lit = mix(remembered, colour, visible);
  gl_FragColor.rgb = mix(vec3(0.024, 0.051, 0.047), lit, max(explored, visible));
}`,
      );
  };
  if (cutout) material.defines = { ...material.defines, FOG_CUTOUT: '' };
  material.customProgramCacheKey = () => `fog-${sway}-${cutout}`;
  return material;
}
