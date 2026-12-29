import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StationId } from '../story';

export interface MergePart {
  geo: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

const SHARED_HITBOX_MAT = new THREE.MeshBasicMaterial({ visible: false });
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();

/**
 * Clones, transforms, normalizes attributes (position, normal, uv), and merges
 * multiple geometries into a single non-indexed BufferGeometry for 1 draw call.
 * Disposes intermediate clones; leaves caller-provided input geometries intact.
 */
export function bakeAndMerge(parts: MergePart[]): THREE.BufferGeometry {
  if (parts.length === 0) {
    throw new Error('bakeAndMerge requires at least one part.');
  }

  const prepared: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();

    if (part.pos || part.rot || part.scale) {
      _tmpPos.set(part.pos?.[0] ?? 0, part.pos?.[1] ?? 0, part.pos?.[2] ?? 0);
      _tmpEuler.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(part.scale?.[0] ?? 1, part.scale?.[1] ?? 1, part.scale?.[2] ?? 1);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      g.applyMatrix4(_tmpMat);
    }

    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const vertCount = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
    }

    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }

    prepared.push(g);
  }

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();

  if (!merged) {
    throw new Error('mergeGeometries failed: mismatched geometry attributes.');
  }
  return merged;
}

/**
 * Invisible raycast hitbox skipped by WebGLRenderer (0 draw calls).
 */
export function createInvisibleHitbox(
  width: number,
  height: number,
  depth: number,
  pos: [number, number, number],
  stationId: StationId,
  action?: 'toggleCorpBust' | 'pressKeycap' | 'toggleFrictionOverride' | 'replayCrack' | 'hexlineCartridge',
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geo, SHARED_HITBOX_MAT);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.userData.stationId = stationId;
  if (action) mesh.userData.action = action;
  return mesh;
}
