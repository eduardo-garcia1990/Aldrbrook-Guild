// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {getSharedAmbientQuadGeometry} from './worldLights';

// ============================================================================
// SEAMLESS 16-BIT PIXEL-ART WATER, RIPPLE & SHORELINE FOAM TEXTURES
// Strict NearestFilter, zero mipmaps, anisotropy = 1, seamless tiling
// ============================================================================

let cachedWaterTileTex: THREE.CanvasTexture | null = null;
let cachedRippleTileTex: THREE.CanvasTexture | null = null;
let cachedShoreFoamTex: THREE.CanvasTexture | null = null;

function finalizePixelTile(
  canvas: HTMLCanvasElement,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = wrapT;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seamless 32x32 16-bit pixel-art water tile encoding:
 * - R channel: 4-tone stepped water depth/wavelet shading (0.0 trough -> 1.0 crest)
 * - G channel: crisp 1px horizontal wave-cap highlight strokes
 * - B channel: subtle dithered caustic specular spots
 */
function getPixelWaterBaseTexture(): THREE.CanvasTexture {
  if (cachedWaterTileTex) return cachedWaterTileTex;
  const W = 32;
  const H = 32;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const img = ctx.createImageData(W, H);

  const hash = (x: number, y: number) => {
    const n = Math.sin(((x & 31) * 127.1 + (y & 31) * 311.7)) * 43758.5453;
    return n - Math.floor(n);
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Seamless periodic coordinates in [0, 2*PI)
      const u = (x / W) * Math.PI * 2;
      const v = (y / H) * Math.PI * 2;

      // Crisp tiled 16-bit interlocking wave troughs & staggered crests
      const swell =
        Math.sin(u * 2 + Math.sin(v * 2) * 0.9) * 0.45 +
        Math.cos(v * 3 + Math.sin(u * 1) * 0.7) * 0.35 +
        Math.sin(u * 3 - v * 2) * 0.2;
      const norm = swell * 0.5 + 0.5;
      const dither = ((x + y) & 1) === 0 ? 0.04 : -0.04;
      const val = norm + dither;

      // Quantized 4-level pixel-art depth bands (no blurry gradients)
      let band = 42; // deep trough
      if (val > 0.74) band = 228; // bright crest band
      else if (val > 0.5) band = 160; // mid-light water
      else if (val > 0.28) band = 102; // mid-deep water

      // Classic 16-bit RPG staggered horizontal pixel wavelet dashes (seamlessly tiled!)
      let crestDash = 0;
      const rowMod = y % 8;
      const shift = Math.floor(y / 8) * 11;
      const rx = (x + shift) % 16;
      if (rowMod === 1 && rx >= 2 && rx <= 7) crestDash = 225;
      else if (rowMod === 2 && rx >= 3 && rx <= 5) crestDash = 115;
      else if (rowMod === 5 && rx >= 9 && rx <= 13) crestDash = 200;

      // Subtle sunlit pixel sparkle seeds on wave crests
      const spark = crestDash > 180 && hash(x, y) > 0.78 ? 255 : hash(x, y) > 0.94 ? 190 : 0;

      const idx = (y * W + x) * 4;
      img.data[idx] = band;
      img.data[idx + 1] = crestDash;
      img.data[idx + 2] = spark;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedWaterTileTex = finalizePixelTile(c, THREE.RepeatWrapping);
  return cachedWaterTileTex;
}

/**
 * Secondary seamless 32x32 pixel-art ripple & glint tile that scrolls gently across
 * the primary water tile to create lively intersecting ripples and crisp light glints.
 */
function getPixelWaterRippleTexture(): THREE.CanvasTexture {
  if (cachedRippleTileTex) return cachedRippleTileTex;
  const W = 32;
  const H = 32;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  // Hand-placed seamless pixel ripple bars (R = ripple highlight, G = glint spark)
  const ripples: Array<[number, number, number, number]> = [
    [2, 3, 5, 190],
    [18, 5, 6, 220],
    [9, 10, 4, 175],
    [25, 13, 5, 210],
    [4, 18, 6, 225],
    [15, 21, 5, 185],
    [27, 25, 4, 200],
    [11, 28, 6, 230],
    [22, 29, 3, 170],
  ];
  for (const [rx, ry, len, strength] of ripples) {
    for (let i = 0; i < len; i++) {
      const px = (rx + i) % W;
      const isCenter = i === Math.floor(len / 2);
      const r = isCenter ? Math.min(255, strength + 25) : strength;
      const g = isCenter ? 255 : i === 0 || i === len - 1 ? 40 : 120;
      ctx.fillStyle = `rgb(${r}, ${g}, 0)`;
      ctx.fillRect(px, ry % H, 1, 1);
    }
  }

  cachedRippleTileTex = finalizePixelTile(c, THREE.RepeatWrapping);
  return cachedRippleTileTex;
}

/**
 * Seamless 32x16 pixel-art shoreline foam strip (strict NearestFilter).
 * V = 0 sits tightly against the riverbank/quay stone edge; V = 1 fades cleanly into water.
 */
export function getPixelShoreFoamTexture(): THREE.CanvasTexture {
  if (cachedShoreFoamTex) return cachedShoreFoamTex;
  const W = 32;
  const H = 16;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  // Scalloped 16-bit shoreline foam profile wrapping cleanly across x = 0..31
  for (let x = 0; x < W; x++) {
    const wave =
      Math.sin((x / W) * Math.PI * 4) * 1.6 +
      Math.cos((x / W) * Math.PI * 6 + 1.1) * 1.1;
    const foamDepth = Math.max(2, Math.min(8, Math.round(4.6 + wave)));

    for (let y = 0; y < H; y++) {
      if (y === 0) {
        // Crisp bright bank-contact pixel line
        ctx.fillStyle = 'rgba(232, 247, 252, 0.92)';
        ctx.fillRect(x, y, 1, 1);
      } else if (y < foamDepth - 1) {
        ctx.fillStyle =
          ((x + y) & 1) === 0
            ? 'rgba(218, 240, 248, 0.78)'
            : 'rgba(170, 214, 228, 0.62)';
        ctx.fillRect(x, y, 1, 1);
      } else if (y === foamDepth - 1) {
        // Broken pixel crest edge
        ctx.fillStyle = 'rgba(238, 250, 255, 0.85)';
        ctx.fillRect(x, y, 1, 1);
      } else if (y === foamDepth + 1 && (x % 4 === 0 || x % 7 === 0)) {
        // Detached floating 1px foam bubble
        ctx.fillStyle = 'rgba(210, 238, 248, 0.55)';
        ctx.fillRect(x, y, 1, 1);
      } else if (y === foamDepth + 3 && x % 9 === 2) {
        ctx.fillStyle = 'rgba(186, 226, 240, 0.35)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedShoreFoamTex = tex;
  return tex;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uWaterTex;
  uniform sampler2D uRippleTex;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uFoamColor;
  uniform vec3 uReflectColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uPixelScale;
  uniform float uSpeed;
  uniform float uRippleMode; // 0.0 = tiled 16-bit river/ocean, 1.0 = circular fountain/spring, 2.0 = molten lava
  uniform float uOpacity;
  uniform vec2 uFlowDir;
  uniform float uBankFoamWidth;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    if (uRippleMode > 0.5 && uRippleMode < 1.5) {
      // Concentric rippling fountain / healing spring pixel rings
      vec2 px = floor((vUv - 0.5) * uPixelScale);
      float dist = length(px);
      float ringA = sin(dist * 0.65 - uTime * 3.2 * uSpeed);
      float ringB = sin(dist * 1.15 - uTime * 2.1 * uSpeed + px.x * 0.25);
      float wave = (ringA * 0.65 + ringB * 0.35) * 0.5 + 0.5;
      float sparkleSeed = hash21(px + floor(uTime * 2.4));
      float shimmer = step(0.92, sparkleSeed) * smoothstep(0.45, 0.9, wave);
      float rNorm = length(vUv - 0.5) * 2.0;
      float edgeFoam = smoothstep(0.76, 0.95, rNorm);

      float bandMid = step(0.42, wave);
      float bandLight = step(0.74, wave);
      vec3 col = mix(uDeepColor, uMidColor, bandMid);
      col = mix(col, uFoamColor, bandLight * 0.42 + edgeFoam * 0.42);
      col = mix(col, uReflectColor, clamp(shimmer * 0.8, 0.0, 0.9));
      float distCam = length(cameraPosition - vWorldPos);
      float fogFactor = smoothstep(uFogNear, uFogFar, distCam);
      col = mix(col, uFogColor, fogFactor);
      gl_FragColor = vec4(col, uOpacity);
      return;
    }

    if (uRippleMode > 1.5) {
      // Molten volcanic lava pixel shader with glowing amber crust fissures
      vec2 px = floor(vWorldPos.xz * uPixelScale);
      vec2 flow = px + floor(uFlowDir * uTime * 2.2 * uSpeed);
      float w1 = sin(flow.x * 0.38 + sin(flow.y * 0.24 + uTime * 0.9) * 1.6);
      float w2 = cos(flow.y * 0.33 - uTime * 0.8 + flow.x * 0.14);
      float wave = (w1 * 0.55 + w2 * 0.45) * 0.5 + 0.5;
      float crust = step(0.68, wave);
      float hotCore = step(0.86, wave);
      vec3 col = mix(uDeepColor, uMidColor, crust);
      col = mix(col, uReflectColor, hotCore);
      float pulse = 0.88 + 0.12 * sin(uTime * 3.4 + px.x * 0.2);
      col *= pulse;
      float distCam = length(cameraPosition - vWorldPos);
      float fogFactor = smoothstep(uFogNear, uFogFar, distCam);
      col = mix(col, uFogColor, fogFactor);
      gl_FragColor = vec4(col, uOpacity);
      return;
    }

    // HD-2D SEAMLESS TILED 16-BIT PIXEL-ART WATER (Strict NearestFilter Texture Sampling)
    // Scale world XZ cleanly into repeating 32x32 pixel-art water tiles
    vec2 tileUv = vWorldPos.xz * (uPixelScale * 0.085);

    // Gentle scrolling UV ripples along primary flow direction + subtle secondary cross-scroll
    vec2 flowNorm = normalize(uFlowDir + vec2(0.0001));
    vec2 crossDir = vec2(-flowNorm.y, flowNorm.x);

    // Quantize UV drift to sub-texel steps so pixel edges stay razor-sharp
    vec2 uvA = tileUv - flowNorm * (uTime * 0.16 * uSpeed) + crossDir * (sin(uTime * 0.65 * uSpeed) * 0.03);
    vec2 uvB = tileUv * 1.0 - flowNorm * (uTime * 0.24 * uSpeed) + crossDir * (uTime * 0.055 * uSpeed);

    vec4 baseSample = texture2D(uWaterTex, uvA);
    vec4 rippleSample = texture2D(uRippleTex, uvB);

    float depthBand = baseSample.r;   // 4-step quantized water tone
    float waveDash = baseSample.g;    // crisp 16-bit wavelet crest dashes
    float sparkSeed = baseSample.b;   // subtle pixel sparkle points
    float rippleBar = rippleSample.r; // scrolling secondary pixel ripples
    float rippleCore = rippleSample.g;

    // Build crisp 4-tone HD-2D water palette from the tiled texture bands
    vec3 col = mix(uDeepColor, uMidColor, smoothstep(0.18, 0.72, depthBand));
    // Crisp sunlit wavelet dashes & scrolling ripple bars
    float crestMix = clamp(waveDash * 0.44 + rippleBar * 0.34, 0.0, 0.78);
    col = mix(col, uFoamColor, crestMix);

    // Soft directional light reflection band sweeping gently across wave highlights
    float lightSweep = sin(vWorldPos.x * 0.22 + vWorldPos.z * 0.14 - uTime * 1.1 * uSpeed) * 0.5 + 0.5;
    float directionalGlint =
      step(0.45, rippleCore) * smoothstep(0.45, 0.92, lightSweep) +
      step(0.65, sparkSeed) * smoothstep(0.55, 0.95, sin(uTime * 2.2 + vWorldPos.x * 0.7 + vWorldPos.z * 0.5) * 0.5 + 0.5) * 0.65;

    float distCam = length(cameraPosition - vWorldPos);
    float glintFade = 1.0 - smoothstep(uFogNear * 0.75, uFogFar, distCam);
    col = mix(col, uReflectColor, clamp(directionalGlint * 0.68, 0.0, 0.85));
    // Selective HDR pinpoint glint for soft bloom on brightest sunlit ripple tips
    col += uReflectColor * smoothstep(0.75, 1.0, directionalGlint) * 0.82 * glintFade;

    // Subtle built-in pixel shoreline foam along riverbanks (when uBankFoamWidth > 0)
    if (uBankFoamWidth > 0.001) {
      float edgeDist = min(vUv.x, 1.0 - vUv.x);
      float wobble = sin(vWorldPos.z * 1.35 - uTime * 2.1 * uSpeed) * 0.018;
      float bankMask = 1.0 - step(uBankFoamWidth + wobble, edgeDist);
      float innerDither = (1.0 - step(uBankFoamWidth * 1.55 + wobble, edgeDist)) * step(0.48, depthBand);
      float foamAlpha = clamp(bankMask * 0.78 + innerDither * 0.38, 0.0, 0.85);
      col = mix(col, mix(uFoamColor, vec3(0.92, 0.97, 1.0), 0.55), foamAlpha);
    }

    // Distance fog matching regional atmosphere
    float fogFactor = smoothstep(uFogNear, uFogFar, distCam);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, uOpacity);
  }
`;

export interface PixelWaterProps {
  position: [number, number, number];
  size?: [number, number];
  radius?: number;
  deepColor?: string;
  midColor?: string;
  foamColor?: string;
  reflectColor?: string;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  pixelScale?: number;
  speed?: number;
  mode?: 'water' | 'fountain' | 'lava';
  flowDir?: [number, number];
  bankFoamWidth?: number;
  opacity?: number;
  paused?: boolean;
}

/**
 * HD-2D 16-Bit Tiled Pixel-Art Water & Lava Surface.
 * Samples seamless NearestFilter pixel-art water & ripple tile textures with gentle
 * scrolling UV ripples, subtle bank foam, and soft directional light glints.
 */
export function PixelWater({
  position,
  size = [10, 10],
  radius,
  deepColor = '#1a4259',
  midColor = '#2c6887',
  foamColor = '#93c5d6',
  reflectColor = '#f5e4bc',
  fogColor = '#d9c5a7',
  fogNear = 115,
  fogFar = 290,
  pixelScale = 2.6,
  speed = 1.0,
  mode = 'water',
  flowDir = [1.0, 0.35],
  bankFoamWidth = 0,
  opacity = 0.96,
  paused = false,
}: PixelWaterProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    return () => {
      try {
        if (mesh?.geometry && !mesh.geometry.userData?.__sharedPooled) {
          mesh.geometry.dispose();
        }
        mat?.dispose();
      } catch {
        // Ignore already-disposed resources.
      }
    };
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: {value: 0},
      uWaterTex: {value: getPixelWaterBaseTexture()},
      uRippleTex: {value: getPixelWaterRippleTexture()},
      uDeepColor: {value: new THREE.Color(deepColor)},
      uMidColor: {value: new THREE.Color(midColor)},
      uFoamColor: {value: new THREE.Color(foamColor)},
      uReflectColor: {value: new THREE.Color(reflectColor)},
      uFogColor: {value: new THREE.Color(fogColor)},
      uFogNear: {value: fogNear},
      uFogFar: {value: fogFar},
      uPixelScale: {value: pixelScale},
      uSpeed: {value: speed},
      uRippleMode: {
        value: mode === 'fountain' ? 1.0 : mode === 'lava' ? 2.0 : 0.0,
      },
      uOpacity: {value: opacity},
      uFlowDir: {value: new THREE.Vector2(flowDir[0], flowDir[1])},
      uBankFoamWidth: {value: bankFoamWidth},
    }),
    // Allocate uniforms once; dynamic updates synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    uniforms.uDeepColor.value.set(deepColor);
    uniforms.uMidColor.value.set(midColor);
    uniforms.uFoamColor.value.set(foamColor);
    uniforms.uReflectColor.value.set(reflectColor);
    uniforms.uFogColor.value.set(fogColor);
    uniforms.uFogNear.value = fogNear;
    uniforms.uFogFar.value = fogFar;
    uniforms.uPixelScale.value = pixelScale;
    uniforms.uSpeed.value = speed;
    uniforms.uRippleMode.value =
      mode === 'fountain' ? 1.0 : mode === 'lava' ? 2.0 : 0.0;
    uniforms.uOpacity.value = opacity;
    uniforms.uFlowDir.value.set(flowDir[0], flowDir[1]);
    uniforms.uBankFoamWidth.value = bankFoamWidth;
  }, [
    uniforms,
    deepColor,
    midColor,
    foamColor,
    reflectColor,
    fogColor,
    fogNear,
    fogFar,
    pixelScale,
    speed,
    mode,
    opacity,
    flowDir,
    bankFoamWidth,
  ]);

  useFrame((_, delta) => {
    if (paused) return;
    uniforms.uTime.value += Math.min(delta, 0.05);
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={radius !== undefined ? [1, 1, 1] : [size[0], size[1], 1]}
      geometry={radius !== undefined ? undefined : sharedQuadGeo}
      receiveShadow={false}>
      {radius !== undefined && <circleGeometry args={[radius, 20]} />}
      <shaderMaterial
        ref={matRef}
        vertexShader={WATER_VERTEX_SHADER}
        fragmentShader={WATER_FRAGMENT_SHADER}
        uniforms={uniforms}
        toneMapped={false}
        transparent={opacity < 1}
        depthWrite={opacity >= 0.99}
      />
    </mesh>
  );
}

/**
 * Animated 16-bit Pixel-Art Shoreline Foam Strip (strict NearestFilter).
 * Hugs riverbanks, harbor quays, and beaches with gently lapping pixel-art foam.
 */
export function PixelShoreFoamStrip({
  position,
  length,
  width = 0.95,
  rotationY = 0,
  scrollSpeed = 0.22,
  phase = 0,
  paused = false,
}: {
  position: [number, number, number];
  length: number;
  width?: number;
  rotationY?: number;
  scrollSpeed?: number;
  phase?: number;
  paused?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
  const tex = useMemo(() => {
    const clone = getPixelShoreFoamTexture().clone();
    clone.magFilter = THREE.NearestFilter;
    clone.minFilter = THREE.NearestFilter;
    clone.generateMipmaps = false;
    clone.anisotropy = 1;
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.ClampToEdgeWrapping;
    clone.repeat.set(Math.max(1, Math.round(length / 4.2)), 1);
    clone.userData.__transient = true;
    clone.needsUpdate = true;
    return clone;
  }, [length]);

  useEffect(() => {
    return () => {
      tex.dispose();
    };
  }, [tex]);

  useEffect(() => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    return () => {
      try {
        if (mesh?.geometry && !mesh.geometry.userData?.__sharedPooled) {
          mesh.geometry.dispose();
        }
        mat?.dispose();
      } catch {
        // Ignore already-disposed resources.
      }
    };
  }, []);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    tex.offset.x = (t * scrollSpeed + phase) % 1;
    // Gentle rhythmic shoreline lap pulsing
    if (matRef.current) {
      matRef.current.opacity = 0.72 + Math.sin(t * 2.4 + phase * 4.0) * 0.14;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh
        ref={meshRef}
        geometry={sharedQuadGeo}
        scale={[length, width, 1]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={2}>
        <meshBasicMaterial
          ref={matRef}
          map={tex}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
