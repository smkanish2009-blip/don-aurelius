import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { getNormalizedCursor, getScrollDynamics } from '../bridge';
import { StudioEnvironment } from '../components/StudioEnvironment';
import { StudioPostProcessing } from '../components/StudioPostProcessing';
import { useSceneVisibility } from '../hooks/useVisibility';

interface HeroDragRef {
  isDragging: boolean;
  prevX: number;
  prevY: number;
  targetRotX: number;
  targetRotY: number;
}

const COIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const COIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uMouse;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.8);

    // Cylindrical radial & Roman sunburst coordinate engraving
    float radial = length(vLocalPos.xz);
    float angle = atan(vLocalPos.z, vLocalPos.x);
    float brush = 0.5 + 0.5 * sin(radial * 54.0 + uMouse.x * 2.0);
    float rays = smoothstep(0.92, 0.99, abs(cos(angle * 8.0)));
    float rings = smoothstep(0.035, 0.0, abs(fract(radial * 2.2) - 0.5));

    vec3 deepObsidianGold = vec3(0.09, 0.06, 0.012);
    vec3 richGold = vec3(0.76, 0.55, 0.12);
    vec3 gleamGold = vec3(1.08, 0.86, 0.34);
    vec3 emeraldGlow = vec3(0.0, 1.45, 0.82);

    vec3 L1 = normalize(vec3(0.55 + uMouse.x * 0.45, 0.75 + uMouse.y * 0.35, 1.0));
    vec3 H1 = normalize(L1 + V);
    float spec = pow(max(dot(N, H1), 0.0), 48.0);

    vec3 baseCol = mix(deepObsidianGold, richGold, 0.32 + 0.52 * ndotv);
    baseCol = mix(baseCol, gleamGold, brush * 0.14 + rays * 0.18 + spec * 0.72);
    baseCol *= (1.0 - rings * 0.42); // dark etched Roman tracks

    // Traveling scan pulse ring
    float pulse = smoothstep(0.045, 0.0, abs(fract(radial * 0.55 - uTime * 0.25) - 0.5));
    vec3 color = baseCol + gleamGold * fresnel * 0.85 + richGold * pulse * 0.55;
    color += emeraldGlow * (fresnel * 0.16 + rings * pulse * 0.45);

    gl_FragColor = vec4(color, 1.0);
  }
`;

interface OrbitNodeConfig {
  radius: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  phase: number;
  isEmerald: boolean;
  scale: number;
}

const ORBIT_NODES: OrbitNodeConfig[] = [
  { radius: 3.75, tiltX: 0.42, tiltZ: 0.24, speed: 0.52, phase: 0.0, isEmerald: false, scale: 0.17 },
  { radius: 3.75, tiltX: 0.42, tiltZ: 0.24, speed: 0.52, phase: Math.PI, isEmerald: true, scale: 0.15 },
  { radius: 4.35, tiltX: -0.38, tiltZ: 0.48, speed: -0.41, phase: 1.1, isEmerald: true, scale: 0.18 },
  { radius: 4.35, tiltX: -0.38, tiltZ: 0.48, speed: -0.41, phase: 4.24, isEmerald: false, scale: 0.14 },
  { radius: 4.9, tiltX: 0.18, tiltZ: -0.52, speed: 0.34, phase: 2.3, isEmerald: false, scale: 0.16 },
  { radius: 4.9, tiltX: 0.18, tiltZ: -0.52, speed: 0.34, phase: 5.44, isEmerald: true, scale: 0.15 },
];

const CANDLE_COUNT = 56;
const RIM_TOOTH_COUNT = 28;

interface CandleSeed {
  angle: number;
  radius: number;
  yOffset: number;
  speed: number;
  height: number;
  phase: number;
  isEmerald: boolean;
}

const AureusCoinRig: React.FC<{ dragState: React.MutableRefObject<HeroDragRef>; reducedMotion: boolean }> = ({
  dragState,
  reducedMotion,
}) => {
  const { size } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const coinClusterRef = useRef<THREE.Group>(null);
  const cageRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const rimTeethRef = useRef<THREE.InstancedMesh>(null);
  const candleBodyRef = useRef<THREE.InstancedMesh>(null);
  const candleWickRef = useRef<THREE.InstancedMesh>(null);
  const orbitNodeRefs = useRef<(THREE.Group | null)[]>([]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const vecTemp = useMemo(() => new THREE.Vector3(), []);

  const coinShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: COIN_VERTEX_SHADER,
        fragmentShader: COIN_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(0, 0) },
        },
      }),
    []
  );

  const candleSeeds = useMemo<CandleSeed[]>(() => {
    const out: CandleSeed[] = [];
    for (let i = 0; i < CANDLE_COUNT; i++) {
      const ratio = i / CANDLE_COUNT;
      out.push({
        angle: ratio * Math.PI * 2 + (i % 3) * 0.25,
        radius: 3.15 + ((i * 7) % 19) * 0.14,
        yOffset: (((i * 11) % 23) / 23 - 0.5) * 4.6,
        speed: 0.12 + ((i * 5) % 9) * 0.022,
        height: 0.24 + ((i * 13) % 10) * 0.055,
        phase: i * 0.61,
        isEmerald: i % 3 === 0,
      });
    }
    return out;
  }, []);

  // Build radial milled teeth around the Sovereign Coin rim + per-instance candle colors once
  useEffect(() => {
    if (rimTeethRef.current) {
      const r = 2.08;
      for (let i = 0; i < RIM_TOOTH_COUNT; i++) {
        const theta = (i / RIM_TOOTH_COUNT) * Math.PI * 2;
        dummy.position.set(Math.cos(theta) * r, Math.sin(theta) * r, 0);
        dummy.rotation.set(0, 0, theta);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rimTeethRef.current.setMatrixAt(i, dummy.matrix);
      }
      rimTeethRef.current.instanceMatrix.needsUpdate = true;
    }

    const goldCol = new THREE.Color('#D4AF37');
    const emeraldCol = new THREE.Color('#00FF94');
    if (candleBodyRef.current && candleWickRef.current) {
      candleSeeds.forEach((seed, idx) => {
        const col = seed.isEmerald ? emeraldCol : goldCol;
        candleBodyRef.current!.setColorAt(idx, col);
        candleWickRef.current!.setColorAt(idx, col);
      });
      if (candleBodyRef.current.instanceColor) candleBodyRef.current.instanceColor.needsUpdate = true;
      if (candleWickRef.current.instanceColor) candleWickRef.current.instanceColor.needsUpdate = true;
    }
  }, [candleSeeds, dummy]);

  useEffect(() => {
    return () => {
      coinShaderMat.dispose();
    };
  }, [coinShaderMat]);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    const damp = 1 - Math.exp(-5.0 * dt);
    const cursor = getNormalizedCursor();
    const scroll = getScrollDynamics();
    const drag = dragState.current;

    const isWide = size.width >= 960;
    const targetGroupX = isWide ? 1.85 : 0;
    const targetGroupY = isWide ? 0.05 : -0.1;
    const targetScale = isWide ? 1.0 : 0.72;

    if (rootRef.current) {
      rootRef.current.position.x = THREE.MathUtils.lerp(rootRef.current.position.x, targetGroupX, damp);
      rootRef.current.position.y = THREE.MathUtils.lerp(
        rootRef.current.position.y,
        targetGroupY - Math.min(1.6, scroll.progress * 2.4),
        damp
      );
      const s = THREE.MathUtils.lerp(rootRef.current.scale.x, targetScale, damp);
      rootRef.current.scale.setScalar(s);
    }

    coinShaderMat.uniforms.uTime.value = t;
    coinShaderMat.uniforms.uMouse.value.set(
      THREE.MathUtils.lerp(coinShaderMat.uniforms.uMouse.value.x, cursor.x, damp),
      THREE.MathUtils.lerp(coinShaderMat.uniforms.uMouse.value.y, cursor.y, damp)
    );

    // Smooth camera parallax reacting to pointer
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, cursor.x * 0.75, damp * 0.75);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, cursor.y * 0.55 + 0.15, damp * 0.75);
    camera.lookAt(isWide ? 0.65 : 0, 0, 0);

    // Coin cluster gentle gyroscope + user drag return
    if (coinClusterRef.current) {
      if (!drag.isDragging) {
        drag.targetRotY = THREE.MathUtils.lerp(drag.targetRotY, 0, damp * 0.45);
        drag.targetRotX = THREE.MathUtils.lerp(drag.targetRotX, 0, damp * 0.45);
      }
      const autoSpinY = Math.sin(t * 0.42) * 0.48 + cursor.x * 0.34;
      const autoTiltX = Math.cos(t * 0.35) * 0.14 - cursor.y * 0.26;
      coinClusterRef.current.rotation.y = THREE.MathUtils.lerp(
        coinClusterRef.current.rotation.y,
        autoSpinY + drag.targetRotY,
        damp
      );
      coinClusterRef.current.rotation.x = THREE.MathUtils.lerp(
        coinClusterRef.current.rotation.x,
        autoTiltX + drag.targetRotX,
        damp
      );
      coinClusterRef.current.rotation.z = THREE.MathUtils.lerp(
        coinClusterRef.current.rotation.z,
        Math.sin(t * 0.25) * 0.08,
        damp
      );
    }

    if (cageRef.current) {
      cageRef.current.rotation.y = -t * 0.18 + cursor.x * 0.25;
      cageRef.current.rotation.x = t * 0.11 + cursor.y * 0.2;
    }

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = t * 0.14;
      outerRingRef.current.rotation.x = Math.PI / 2.25 + cursor.y * 0.15;
    }

    // Orbiting market data nodes on inclined orbital tracks
    for (let i = 0; i < ORBIT_NODES.length; i++) {
      const nodeGroup = orbitNodeRefs.current[i];
      if (!nodeGroup) continue;
      const cfg = ORBIT_NODES[i];
      const theta = t * cfg.speed + cfg.phase;
      vecTemp.set(Math.cos(theta) * cfg.radius, 0, Math.sin(theta) * cfg.radius);
      vecTemp.applyAxisAngle(THREE.Object3D.DEFAULT_UP, 0);
      const cosX = Math.cos(cfg.tiltX);
      const sinX = Math.sin(cfg.tiltX);
      const y1 = vecTemp.y * cosX - vecTemp.z * sinX;
      const z1 = vecTemp.y * sinX + vecTemp.z * cosX;
      const cosZ = Math.cos(cfg.tiltZ);
      const sinZ = Math.sin(cfg.tiltZ);
      const x2 = vecTemp.x * cosZ - y1 * sinZ;
      const y2 = vecTemp.x * sinZ + y1 * cosZ;
      nodeGroup.position.set(x2, y2, z1);
      nodeGroup.rotation.y = t * 0.9;
      nodeGroup.rotation.x = t * 0.6;
    }

    // Dynamic 3D candlestick particles rising gently in orbital field
    if (candleBodyRef.current && candleWickRef.current) {
      for (let i = 0; i < CANDLE_COUNT; i++) {
        const s = candleSeeds[i];
        const orb = s.angle + t * s.speed * 0.45 + cursor.x * 0.18;
        const driftY = Math.sin(t * 0.9 + s.phase) * 0.32 + s.yOffset + cursor.y * 0.28;
        const pulseScale = 0.72 + 0.42 * (0.5 + 0.5 * Math.sin(t * 1.8 + s.phase));
        const bodyH = s.height * pulseScale;

        dummy.position.set(Math.cos(orb) * s.radius, driftY, Math.sin(orb) * s.radius);
        dummy.rotation.set(0, -orb, 0);
        dummy.scale.set(0.052, bodyH, 0.052);
        dummy.updateMatrix();
        candleBodyRef.current.setMatrixAt(i, dummy.matrix);

        dummy.scale.set(0.011, bodyH * 1.85 + 0.12, 0.011);
        dummy.updateMatrix();
        candleWickRef.current.setMatrixAt(i, dummy.matrix);
      }
      candleBodyRef.current.instanceMatrix.needsUpdate = true;
      candleWickRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={rootRef}>
      <Float
        speed={reducedMotion ? 0 : 1.5}
        rotationIntensity={reducedMotion ? 0 : 0.12}
        floatIntensity={reducedMotion ? 0 : 0.35}
        floatingRange={[-0.12, 0.12]}
      >
        <group ref={coinClusterRef}>
          {/* Sculpted Roman Aureus Coin Blank with Custom GLSL Gold Shader */}
          <mesh rotation={[Math.PI / 2, 0, 0]} material={coinShaderMat}>
            <cylinderGeometry args={[2.0, 2.0, 0.24, 64]} />
          </mesh>

          {/* Raised Milled Gold Edge Collar */}
          <mesh>
            <torusGeometry args={[2.02, 0.09, 20, 96]} />
            <meshPhysicalMaterial
              color="#D4AF37"
              metalness={0.96}
              roughness={0.16}
              clearcoat={1}
              clearcoatRoughness={0.08}
              envMapIntensity={1.5}
            />
          </mesh>

          {/* Concentric Beveled Gold Roman Crown Collars (Front & Back Relief) */}
          <mesh position={[0, 0, 0.13]}>
            <torusGeometry args={[1.48, 0.042, 18, 72]} />
            <meshPhysicalMaterial
              color="#D4AF37"
              metalness={0.94}
              roughness={0.18}
              clearcoat={1}
              clearcoatRoughness={0.08}
              emissive="#473307"
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh position={[0, 0, -0.13]}>
            <torusGeometry args={[1.48, 0.042, 18, 72]} />
            <meshPhysicalMaterial
              color="#D4AF37"
              metalness={0.94}
              roughness={0.18}
              clearcoat={1}
              clearcoatRoughness={0.08}
              emissive="#473307"
              emissiveIntensity={0.35}
            />
          </mesh>

          {/* Sculpted Octagonal Imperial Frame & Filigree Ring */}
          <mesh position={[0, 0, 0.135]}>
            <ringGeometry args={[0.72, 1.05, 8]} />
            <meshPhysicalMaterial
              color="#D4AF37"
              metalness={0.92}
              roughness={0.2}
              clearcoat={1}
              emissive="#543D0A"
              emissiveIntensity={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0, -0.135]}>
            <ringGeometry args={[0.72, 1.05, 8]} />
            <meshPhysicalMaterial
              color="#D4AF37"
              metalness={0.92}
              roughness={0.2}
              clearcoat={1}
              emissive="#543D0A"
              emissiveIntensity={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Exposed Emerald Sovereign Core Seal (Front & Back) */}
          <mesh position={[0, 0, 0.145]}>
            <torusGeometry args={[0.56, 0.032, 16, 56]} />
            <meshStandardMaterial
              color="#00FF94"
              emissive="#00FF94"
              emissiveIntensity={1.6}
              toneMapped={false}
              roughness={0.2}
              metalness={0.5}
            />
          </mesh>
          <mesh position={[0, 0, -0.145]}>
            <torusGeometry args={[0.56, 0.032, 16, 56]} />
            <meshStandardMaterial
              color="#00FF94"
              emissive="#00FF94"
              emissiveIntensity={1.6}
              toneMapped={false}
              roughness={0.2}
              metalness={0.5}
            />
          </mesh>

          {/* Inner Architectural Gold Wireframe Crown Medallion */}
          <mesh position={[0, 0, 0]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshBasicMaterial color="#F2D982" wireframe transparent opacity={0.85} />
          </mesh>

          {/* Radial Roman Coin Facets */}
          <instancedMesh ref={rimTeethRef} args={[undefined, undefined, RIM_TOOTH_COUNT]}>
            <boxGeometry args={[0.14, 0.045, 0.28]} />
            <meshPhysicalMaterial color="#F2D272" metalness={0.95} roughness={0.18} clearcoat={0.9} />
          </instancedMesh>
        </group>

        {/* Counter-Rotating Structural Gold Wireframe Geodesic Cage */}
        <mesh ref={cageRef}>
          <icosahedronGeometry args={[2.92, 1]} />
          <meshBasicMaterial color="#D4AF37" wireframe transparent opacity={0.28} />
        </mesh>

        {/* Precision Meridian Ring */}
        <mesh ref={outerRingRef}>
          <torusGeometry args={[3.35, 0.015, 8, 96]} />
          <meshBasicMaterial color="#D4AF37" transparent opacity={0.35} />
        </mesh>
      </Float>

      {/* Inclined Orbital Paths */}
      <mesh rotation={[0.42, 0, 0.24]}>
        <torusGeometry args={[3.75, 0.01, 8, 100]} />
        <meshBasicMaterial color="#D4AF37" transparent opacity={0.22} />
      </mesh>
      <mesh rotation={[-0.38, 0, 0.48]}>
        <torusGeometry args={[4.35, 0.01, 8, 100]} />
        <meshBasicMaterial color="#00FF94" transparent opacity={0.16} />
      </mesh>
      <mesh rotation={[0.18, 0, -0.52]}>
        <torusGeometry args={[4.9, 0.008, 8, 100]} />
        <meshBasicMaterial color="#D4AF37" transparent opacity={0.18} />
      </mesh>

      {/* Orbiting Glowing Market Data Nodes */}
      {ORBIT_NODES.map((cfg, i) => (
        <group
          key={i}
          ref={(el) => {
            orbitNodeRefs.current[i] = el;
          }}
        >
          <mesh>
            <octahedronGeometry args={[cfg.scale, 0]} />
            <meshStandardMaterial
              color={cfg.isEmerald ? '#00FF94' : '#F4D57B'}
              emissive={cfg.isEmerald ? '#00FF94' : '#D4AF37'}
              emissiveIntensity={2.0}
              toneMapped={false}
              roughness={0.18}
              metalness={0.6}
            />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[cfg.scale * 1.65, 0]} />
            <meshBasicMaterial
              color={cfg.isEmerald ? '#00FF94' : '#D4AF37'}
              wireframe
              transparent
              opacity={0.42}
            />
          </mesh>
        </group>
      ))}

      {/* Dynamic 3D Candlestick Bodies & Wicks */}
      <instancedMesh ref={candleBodyRef} args={[undefined, undefined, CANDLE_COUNT]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          roughness={0.25}
          metalness={0.75}
          emissive="#D4AF37"
          emissiveIntensity={0.42}
          transparent
          opacity={0.85}
        />
      </instancedMesh>
      <instancedMesh ref={candleWickRef} args={[undefined, undefined, CANDLE_COUNT]}>
        <cylinderGeometry args={[0.5, 0.5, 1, 6]} />
        <meshBasicMaterial transparent opacity={0.55} />
      </instancedMesh>

      {/* Subtle Ambient Gold Micro-Particles */}
      <Sparkles count={45} scale={[11, 7, 7]} size={1.6} speed={0.25} opacity={0.42} color="#D4AF37" />
    </group>
  );
};

export const ImperialCoinHeroMount: React.FC<{ container: HTMLElement }> = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const visible = useSceneVisibility(hostRef);
  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const dragState = useRef<HeroDragRef>({
    isDragging: false,
    prevX: 0,
    prevY: 0,
    targetRotX: 0,
    targetRotY: 0,
  });

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.current.isDragging) return;
      const dx = e.clientX - dragState.current.prevX;
      const dy = e.clientY - dragState.current.prevY;
      dragState.current.targetRotY = THREE.MathUtils.clamp(dragState.current.targetRotY + dx * 0.0085, -1.6, 1.6);
      dragState.current.targetRotX = THREE.MathUtils.clamp(dragState.current.targetRotX + dy * 0.0085, -0.9, 0.9);
      dragState.current.prevX = e.clientX;
      dragState.current.prevY = e.clientY;
    };

    const onPointerUp = () => {
      dragState.current.isDragging = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <div
      ref={hostRef}
      style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'pan-y' }}
      onPointerDown={(e) => {
        dragState.current.isDragging = true;
        dragState.current.prevX = e.clientX;
        dragState.current.prevY = e.clientY;
      }}
    >
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={isNarrow ? [1, 1.5] : [1, 2]}
        camera={{ position: [0, 0.15, 9.2], fov: 40, near: 0.1, far: 100 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y' }}
      >
        <ambientLight intensity={0.28} />
        <directionalLight position={[6, 7, 8]} intensity={2.2} color="#FFF3C4" />
        <directionalLight position={[-6, -3, 5]} intensity={1.1} color="#D4AF37" />
        <pointLight position={[2, 1.5, 4.5]} intensity={16} distance={24} color="#00FF94" />

        <StudioEnvironment intensity={1.0} />
        <AureusCoinRig dragState={dragState} reducedMotion={reducedMotion} />
        <StudioPostProcessing
          bloomIntensity={0.4}
          luminanceThreshold={1}
          vignetteDarkness={0.62}
          noiseOpacity={0.02}
          multisampling={isNarrow ? 0 : 4}
        />
      </Canvas>
    </div>
  );
};
