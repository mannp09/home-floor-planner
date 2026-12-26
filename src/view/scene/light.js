// Light inside a room, worked out for each point from the room's own four walls:
// corners go dark, a room gets as much sky as it has glass, and at night a lamp in the
// middle comes on. Because every face knows its room, no light leaks through a wall.
//
// The same code cuts the walls: anything above uCut is flattened onto the cut.

import { MeshStandardMaterial, Vector3, Vector4 } from '../../../vendor/three/three.module.min.js';

export const shared = { uCut: { value: 9 }, uLamp: { value: 0 }, uInk: { value: new Vector3(0.012, 0.012, 0.014) } };

const VERTEX = `
#include <common>
varying vec3 vPlace;
varying vec3 vFace;
varying float vCapped;
varying vec4 vRoom;
varying vec4 vOpen;
varying float vSky;
uniform float uCut;
#ifdef BY_FACE
attribute vec4 aRoom;
attribute vec4 aOpen;
attribute vec3 aInfo; // sky, bottom of the block, 1 for a hidden top
#else
uniform vec4 uRoom;
uniform float uSky;
#endif
`;

const PLACE = `
vec3 transformed = vec3(position);
vCapped = 0.0;
#ifdef BY_FACE
bool gone = aInfo.y >= uCut - 0.001 || (aInfo.z > 0.5 && uCut >= position.y);
if (gone) transformed = vec3(0.0, -99.0, 0.0);
else if (position.y > uCut) {
  transformed.y = uCut;
  vCapped = normal.y > 0.5 ? 1.0 : 0.0;
}
vRoom = aRoom;
vOpen = aOpen;
vSky = aInfo.x;
#else
vRoom = uRoom;
vOpen = vec4(1.0);
vSky = uSky;
#endif
vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFace = normalize(mat3(modelMatrix) * normal);
`;

const FRAGMENT = `
#include <common>
varying vec3 vPlace;
varying vec3 vFace;
varying float vCapped;
varying vec4 vRoom;
varying vec4 vOpen;
varying float vSky;
uniform float uLamp;
uniform vec3 uInk;
float corner(float away, float turned) {
  return mix(1.0, 0.5 + 0.5 * smoothstep(0.0, 2.6, away + 0.12), 1.0 - turned);
}
`;

const SHADE = `
#include <aomap_fragment>
{
  float shade = 1.0;
  vec3 n = abs(vFace);
  if (vRoom.z > vRoom.x) {
    shade *= corner(vPlace.x - vRoom.x + vOpen.x * 9.0, n.x) * corner(vRoom.z - vPlace.x + vOpen.z * 9.0, n.x);
    shade *= corner(vPlace.z - vRoom.y + vOpen.y * 9.0, n.z) * corner(vRoom.w - vPlace.z + vOpen.w * 9.0, n.z);
    shade *= corner(vPlace.y, n.y) * mix(1.0, corner(9.0 - vPlace.y, n.y), 0.7);
    vec3 lamp = vec3((vRoom.x + vRoom.z) * 0.5, 7.4, (vRoom.y + vRoom.w) * 0.5) - vPlace;
    float away = length(lamp);
    float falls = max(dot(normalize(vFace), lamp / away), 0.0) * 0.82 + 0.18;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * uLamp * falls * shade / (1.0 + 0.022 * away * away);
  } else {
    shade *= corner(vPlace.y, n.y);
  }
  reflectedLight.indirectDiffuse *= shade * vSky;
  reflectedLight.indirectSpecular *= shade * vSky;
}
`;

/** A material that knows about rooms. `room` gives one item its own room, otherwise every face carries one. */
export function roomMaterial(options, room) {
  const material = new MeshStandardMaterial({ roughness: 0.86, metalness: 0, vertexColors: true, ...options });
  if (!room) material.defines = { ...material.defines, BY_FACE: '' };
  const own = room ? { uRoom: { value: new Vector4() }, uSky: { value: 1 } } : {};
  material.userData.own = own;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX).replace('#include <begin_vertex>', PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT)
      .replace('#include <aomap_fragment>', SHADE)
      .replace('#include <opaque_fragment>', 'if (vCapped > 0.5) outgoingLight = uInk;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => (room ? 'item' : 'face');
  return material;
}

/** Cut any other material at the same height. Its mesh needs the aInfo attribute. */
export function alsoCut(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCut = shared.uCut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uCut;\nattribute vec3 aInfo;')
      .replace('#include <begin_vertex>', 'vec3 transformed = aInfo.y >= uCut - 0.001 ? vec3(0.0, -99.0, 0.0) : vec3(position.x, min(position.y, uCut), position.z);');
  };
  return material;
}
