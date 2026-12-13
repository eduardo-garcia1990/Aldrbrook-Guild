// tslint:disable
/* eslint-disable */
import React from 'react';
import * as THREE from 'three';
import type {HeroClassId} from './types';

let cachedGradient: THREE.DataTexture | null = null;

/**
 * Crisp 4-band anime cel-shading gradient map for THREE.MeshToonMaterial.
 */
export function getAnimeToonGradient(): THREE.DataTexture {
  if (cachedGradient) return cachedGradient;
  // 4 distinct luminance bands: deep shadow, mid shadow, sunlit base, bright highlight
  const data = new Uint8Array([
    108, 108, 128, 255,
    172, 172, 184, 255,
    228, 228, 232, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradient = tex;
  return tex;
}

const outlineMatCache = new THREE.MeshBasicMaterial({
  color: '#1b1629',
  side: THREE.BackSide,
});

/**
 * Converts MeshStandardMaterial meshes inside a prefab character/animal group
 * to crisp cel-shaded MeshToonMaterial and attaches subtle anime ink outlines.
 */
export function stylizeGroupAnime(
  root: THREE.Object3D | null,
  addOutline = true,
) {
  if (!root) return;
  const grad = getAnimeToonGradient();
  const meshes: THREE.Mesh[] = [];

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.__animeOutline) {
      meshes.push(obj);
    }
  });

  for (const mesh of meshes) {
    const mat = mesh.material;
    if (
      mat instanceof THREE.MeshStandardMaterial &&
      !mesh.userData.__toonConverted
    ) {
      const toon = new THREE.MeshToonMaterial({
        color: mat.color.clone(),
        emissive: mat.emissive.clone(),
        emissiveIntensity: mat.emissiveIntensity,
        transparent: mat.transparent,
        opacity: mat.opacity,
        side: mat.side,
        gradientMap: grad,
      });
      mesh.material = toon;
      mesh.userData.__toonConverted = true;
    }

    if (
      addOutline &&
      !mesh.userData.__hasOutline &&
      mesh.geometry &&
      !(mesh.material instanceof THREE.MeshBasicMaterial)
    ) {
      const outline = new THREE.Mesh(mesh.geometry, outlineMatCache);
      outline.scale.setScalar(1.065);
      outline.userData.__animeOutline = true;
      outline.castShadow = false;
      outline.receiveShadow = false;
      mesh.add(outline);
      mesh.userData.__hasOutline = true;
    }
  }
}

export const ANIME_HAIR_COLORS: Record<HeroClassId, string> = {
  fighter: '#991b1b',
  mage: '#312e81',
  cleric: '#f59e0b',
  rogue: '#1e1b4b',
  paladin: '#fef08a',
  ranger: '#065f46',
};

export const ANIME_EYE_COLORS: Record<HeroClassId, string> = {
  fighter: '#f97316',
  mage: '#38bdf8',
  cleric: '#facc15',
  rogue: '#c084fc',
  paladin: '#60a5fa',
  ranger: '#4ade80',
};

/**
 * Crisp anime-styled SVG class portrait badge for RPG menus, battle cards, and creator.
 */
export function ClassPortraitBadge({
  classId,
  tunicColor,
  size = 28,
}: {
  classId: HeroClassId;
  tunicColor: string;
  size?: number;
}) {
  const hair = ANIME_HAIR_COLORS[classId];
  const eye = ANIME_EYE_COLORS[classId];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className="shrink-0 rounded-lg border border-amber-300/60 shadow-inner bg-slate-900">
      <defs>
        <linearGradient id={`bg-${classId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tunicColor} stopOpacity="0.85" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="6" fill={`url(#bg-${classId})`} />
      {/* Stylized anime shoulders / cloak */}
      <path
        d="M5 35 C7 25, 29 25, 31 35 Z"
        fill={tunicColor}
        stroke="#1b1629"
        strokeWidth="1.5"
      />
      {/* Anime face */}
      <path
        d="M11 13 C11 8, 25 8, 25 13 C25 21, 21 25, 18 25 C15 25, 11 21, 11 13 Z"
        fill="#fde2c8"
        stroke="#1b1629"
        strokeWidth="1.4"
      />
      {/* Large expressive anime eyes + white highlights */}
      <ellipse cx="14.5" cy="17.5" rx="2.1" ry="2.6" fill="#1b1629" />
      <ellipse cx="21.5" cy="17.5" rx="2.1" ry="2.6" fill="#1b1629" />
      <circle cx="14.5" cy="18.1" r="1.3" fill={eye} />
      <circle cx="21.5" cy="18.1" r="1.3" fill={eye} />
      <circle cx="13.8" cy="16.6" r="0.8" fill="#ffffff" />
      <circle cx="20.8" cy="16.6" r="0.8" fill="#ffffff" />
      {/* Spiky anime bangs */}
      <path
        d="M9 15 C9 7, 27 7, 27 15 L24 11 L21 15 L18 10 L15 15 L12 11 Z"
        fill={hair}
        stroke="#1b1629"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Class emblem glint */}
      {classId === 'mage' && (
        <polygon
          points="18,2 10,10 26,10"
          fill={tunicColor}
          stroke="#fde047"
          strokeWidth="1"
        />
      )}
      {classId === 'cleric' && (
        <circle cx="18" cy="7" r="2.2" fill="#fde047" />
      )}
      {classId === 'paladin' && (
        <polygon points="18,3 15,8 21,8" fill="#fde047" />
      )}
    </svg>
  );
}
