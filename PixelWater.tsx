// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';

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
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uFoamColor;
  uniform vec3 uReflectColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uPixelScale;
  uniform float uSpeed;
  uniform float uRippleMode; // 0.0 = ocean/lake/river, 1.0 = circular fountain/spring, 2.0 = molten lava
  uniform float uOpacity;
  uniform vec2 uFlowDir;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // Quantize to a crisp 16-bit pixel grid in world space (or local UV for circular basins)
    vec2 samplePos = uRippleMode > 0.5 && uRippleMode < 1.5
      ? (vUv - 0.5) * uPixelScale
      : vWorldPos.xz * uPixelScale;
    vec2 px = floor(samplePos);

    float wave = 0.0;
    float shimmer = 0.0;
    float edgeFoam = 0.0;

    if (uRippleMode > 0.5 && uRippleMode < 1.5) {
      // Concentric rippling fountain / healing spring pixel rings
      float dist = length(px);
      float ringA = sin(dist * 0.65 - uTime * 3.2 * uSpeed);
      float ringB = sin(dist * 1.15 - uTime * 2.1 * uSpeed + px.x * 0.25);
      wave = (ringA * 0.65 + ringB * 0.35) * 0.5 + 0.5;
      float sparkleSeed = hash21(px + floor(uTime * 2.4));
      shimmer = step(0.92, sparkleSeed) * smoothstep(0.45, 0.9, wave);
      float rNorm = length(vUv - 0.5) * 2.0;
      edgeFoam = smoothstep(0.76, 0.95, rNorm);
    } else if (uRippleMode > 1.5) {
      // Molten volcanic lava pixel shader with glowing amber crust fissures
      vec2 flow = px + floor(uFlowDir * uTime * 2.2 * uSpeed);
      float w1 = sin(flow.x * 0.38 + sin(flow.y * 0.24 + uTime * 0.9) * 1.6);
      float w2 = cos(flow.y * 0.33 - uTime * 0.8 + flow.x * 0.14);
      wave = (w1 * 0.55 + w2 * 0.45) * 0.5 + 0.5;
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
    } else {
      // Lakes, rivers & Outer Ocean: crisp stepped dual-sine ripples & sun/moon reflection glints
      vec2 flowA = px + floor(uFlowDir * uTime * 3.0 * uSpeed);
      vec2 flowB = px + floor(vec2(-uFlowDir.y, uFlowDir.x) * uTime * 1.6 * uSpeed);
      float r1 = sin(flowA.x * 0.26 + flowA.y * 0.18 + uTime * 1.7 * uSpeed);
      float r2 = cos(flowB.x * 0.19 - flowB.y * 0.29 - uTime * 1.3 * uSpeed);
      float r3 = sin((flowA.x + flowB.y) * 0.42 + uTime * 2.3 * uSpeed);
      wave = (r1 * 0.45 + r2 * 0.35 + r3 * 0.2) * 0.5 + 0.5;

      // Soft directional light reflection bands dancing across pixel wave crests
      float specBand = sin(px.x * 0.11 + px.y * 0.08 - uTime * 1.15 * uSpeed) * 0.5 + 0.5;
      float crest = smoothstep(0.62, 0.86, wave);
      float glintNoise = hash21(px + vec2(floor(uTime * 1.8), 0.0));
      shimmer = crest * (0.45 * smoothstep(0.58, 0.92, specBand) + 0.55 * step(0.93, glintNoise));

      // Subtle bank/shore foam along river & lake borders
      float border = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      edgeFoam = 1.0 - smoothstep(0.0, 0.045, border);
    }

    // Crisp 4-band painterly pixel-art water shading
    float bandMid = step(0.42, wave);
    float bandLight = step(0.74, wave);
    vec3 col = mix(uDeepColor, uMidColor, bandMid);
    col = mix(col, uFoamColor, bandLight * 0.42 + edgeFoam * 0.35);

    // Add soft directional sun/moon reflection highlights + selective HDR pinpoint glints for bloom
    float softReflect = clamp(shimmer * 0.78, 0.0, 0.88);
    col = mix(col, uReflectColor, softReflect);
    float pinpointGlint = smoothstep(0.68, 0.96, shimmer) * (1.0 - smoothstep(uFogNear * 0.8, uFogFar, length(cameraPosition - vWorldPos)));
    col += uReflectColor * pinpointGlint * 1.15;

    // Gentle distance fog matching the region's atmospheric mist
    float distCam = length(cameraPosition - vWorldPos);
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
  opacity?: number;
  paused?: boolean;
}

/**
 * Crisp 16-bit Pixel-Art Water & Lava Shader Surface.
 * Renders quantized pixel ripples, gentle flow, and soft sun/moonlight reflections
 * for fountains, woodland rivers, coastal lakes, the Outer Ocean, and dungeon chasms.
 */
export function PixelWater({
  position,
  size = [10, 10],
  radius,
  deepColor = '#1c3e52',
  midColor = '#2c5d75',
  foamColor = '#8cb4c4',
  reflectColor = '#f5e4bc',
  fogColor = '#d9c5a7',
  fogNear = 115,
  fogFar = 290,
  pixelScale = 2.6,
  speed = 1.0,
  mode = 'water',
  flowDir = [1.0, 0.35],
  opacity = 0.96,
  paused = false,
}: PixelWaterProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: {value: 0},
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
    }),
    // Only allocate once; sync dynamic theme colors in useEffect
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
  ]);

  useFrame((_, delta) => {
    if (paused) return;
    uniforms.uTime.value += Math.min(delta, 0.05);
  });

  return (
    <mesh
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow={false}>
      {radius !== undefined ? (
        <circleGeometry args={[radius, 20]} />
      ) : (
        <planeGeometry args={size} />
      )}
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
