import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import {
  getNormalizedCursor,
  getScrollDynamics,
  heroStore,
  HeroBridgeState,
} from '../bridge';
import { StudioEnvironment } from '../components/StudioEnvironment';
import { StudioPostProcessing } from '../components/StudioPostProcessing';
import { useSceneVisibility } from '../hooks/useVisibility';

interface QuantumCoreMeshProps {
  dragState: React.MutableRefObject<{
    isDragging: boolean;
    prevX: number;
    prevY: number;
    targetRotX: number;
    targetRotY: number;
    hoverX: number;
    hoverY: number;
  }>;
}

const GIMBAL_RING_CONFIGS = [
  { radius: 6.8, tube: 0.085, color: '#F5D061', rotX: Math.PI / 2.5, rotY: 0, rotZ: 0 },
  { radius: 7.6, tube: 0.065, color: '#E5A638', rotX: 0, rotY: Math.PI / 3, rotZ: 0.2 },
  { radius: 8.4, tube: 0.045, color: '#CBD5E1', rotX: Math.PI / 4, rotY: Math.PI / 4, rotZ: -0.15 },
];

const QuantumCoreRig: React.FC<QuantumCoreMeshProps> = ({ dragState }) => {
  const coreGroupRef = useRef<THREE.Group>(null);
  const gimbalGroupRef = useRef<THREE.Group>(null);
  const innerCoreRef = useRef<THREE.Mesh>(null);
  const outerMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const latticeMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const innerMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const vectorRefs = useRef<(THREE.Mesh | null)[]>([]);
  const vectorMatRefs = useRef<(THREE.MeshPhysicalMaterial | null)[]>([]);
  const lightCyanRef = useRef<THREE.PointLight>(null);
  const lightGoldRef = useRef<THREE.PointLight>(null);

  const heroStateRef = useRef<HeroBridgeState>(heroStore.get());

  useEffect(() => {
    heroStateRef.current = heroStore.get();
    return heroStore.subscribe((next) => {
      heroStateRef.current = next;
    });
  }, []);

  // Deterministic Monte Carlo Jump-Diffusion Trajectory Curves built once
  const trajectoryGeometries = useMemo(() => {
    const geoms: { geo: THREE.TubeGeometry; isGold: boolean }[] = [];
    for (let i = 0; i < 6; i++) {
      const points: THREE.Vector3[] = [];
      const startX = -9.2 + (i % 2) * 0.9;
      const endX = 9.2 - (i % 2) * 0.9;
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = startX + (endX - startX) * t;
        const y = Math.sin(t * Math.PI * 2 + i * 1.05) * 3.1 + Math.cos(t * 7 + i) * 0.55;
        const z = Math.cos(t * Math.PI * 2 + i * 1.05) * 3.1 + Math.sin(t * 5 + i) * 0.55;
        points.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(points);
      geoms.push({
        geo: new THREE.TubeGeometry(curve, 44, 0.048, 10, false),
        isGold: i % 2 === 0,
      });
    }
    return geoms;
  }, []);

  useEffect(() => {
    return () => {
      trajectoryGeometries.forEach((item) => item.geo.dispose());
    };
  }, [trajectoryGeometries]);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = 1 - Math.exp(-5.5 * dt);
    const t = clock.getElapsedTime();
    const drag = dragState.current;
    const hs = heroStateRef.current;
    const cursor = getNormalizedCursor();
    const scrollDyn = getScrollDynamics();

    const isWireframe = hs.mode === 'WIREFRAME';
    const isVectors = hs.mode === 'VECTORS';
    const isGimbal = hs.mode === 'GIMBAL';

    // Update material states imperatively so React & EffectComposer never tear down passes
    if (outerMatRef.current && outerMatRef.current.wireframe !== isWireframe) {
      outerMatRef.current.wireframe = isWireframe;
      outerMatRef.current.needsUpdate = true;
    }
    if (innerMatRef.current && innerMatRef.current.wireframe !== isWireframe) {
      innerMatRef.current.wireframe = isWireframe;
      innerMatRef.current.needsUpdate = true;
    }
    if (latticeMatRef.current) {
      const targetEmissive = isWireframe ? 1.25 : 0.25;
      const targetOpacity = isWireframe ? 0.8 : 0.42;
      latticeMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        latticeMatRef.current.emissiveIntensity,
        targetEmissive,
        damp
      );
      latticeMatRef.current.opacity = THREE.MathUtils.lerp(
        latticeMatRef.current.opacity,
        targetOpacity,
        damp
      );
    }

    const targetVecScale = isVectors ? 1.28 : 1.0;
    const targetVecEmissive = isVectors ? 1.85 : 0.45;
    const targetVecOpacity = isVectors ? 0.94 : 0.62;
    vectorRefs.current.forEach((mesh, idx) => {
      if (mesh) {
        const s = THREE.MathUtils.lerp(mesh.scale.x, targetVecScale, damp);
        mesh.scale.setScalar(s);
      }
      const mat = vectorMatRefs.current[idx];
      if (mat) {
        mat.emissiveIntensity = THREE.MathUtils.lerp(
          mat.emissiveIntensity,
          targetVecEmissive,
          damp
        );
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetVecOpacity, damp);
      }
    });

    if (coreGroupRef.current) {
      if (!drag.isDragging) {
        const autoSpeed = isGimbal ? 0.02 : 0.005;
        drag.targetRotY += autoSpeed;
      }
      const scrollTilt = THREE.MathUtils.clamp(scrollDyn.velocity * 0.008, -0.25, 0.25);
      const goalY = drag.targetRotY + cursor.x * 0.42;
      const goalX = drag.targetRotX - cursor.y * 0.28 + scrollTilt;

      coreGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        coreGroupRef.current.rotation.y,
        goalY,
        damp
      );
      coreGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        coreGroupRef.current.rotation.x,
        goalX,
        damp
      );
    }

    if (gimbalGroupRef.current) {
      gimbalGroupRef.current.rotation.z += isGimbal ? 0.022 : 0.009;
      gimbalGroupRef.current.rotation.x -= isGimbal ? 0.014 : 0.0055;
    }

    if (innerCoreRef.current) {
      const pulse = 1 + Math.sin(t * 2.8) * 0.07;
      innerCoreRef.current.scale.setScalar(pulse);
      innerCoreRef.current.rotation.y -= 0.018;
      innerCoreRef.current.rotation.z += 0.009;
    }

    if (lightGoldRef.current) {
      lightGoldRef.current.position.set(Math.sin(t * 0.7) * 16, 10, Math.cos(t * 0.7) * 16);
    }
    if (lightCyanRef.current) {
      lightCyanRef.current.position.set(Math.cos(t * 0.5) * -16, -8, Math.sin(t * 0.5) * -16);
      const targetIntensity = hs.chapterIndex === 2 ? 3.2 : 1.8;
      lightCyanRef.current.intensity = THREE.MathUtils.lerp(
        lightCyanRef.current.intensity,
        targetIntensity,
        damp
      );
    }

    // Subtle global cursor + Lenis scroll-velocity parallax on the 3D camera
    const targetCamX = cursor.x * 1.45;
    const targetCamY = cursor.y * 0.85;
    const targetCamZ =
      21.5 +
      Math.sin(hs.scrollRatio * Math.PI) * 3.2 -
      Math.min(1.2, Math.abs(scrollDyn.velocity) * 0.025);

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, damp);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, damp);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, damp);
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <pointLight ref={lightGoldRef} color="#FFE484" intensity={2.4} distance={55} decay={1.6} />
      <pointLight ref={lightCyanRef} color="#38BDF8" intensity={1.8} distance={55} decay={1.6} />
      <directionalLight position={[8, 14, 10]} color="#FFF5D6" intensity={1.6} />

      <Float
        speed={1.65}
        rotationIntensity={0.32}
        floatIntensity={0.7}
        floatingRange={[-0.25, 0.25]}
      >
        <group ref={coreGroupRef}>
        {/* 1. Faceted 24K Imperial Gold Quantum Shell */}
        <mesh>
          <icosahedronGeometry args={[4.6, 1]} />
          <meshPhysicalMaterial
            ref={outerMatRef}
            color="#d8a832"
            metalness={0.96}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.07}
            iridescence={0.22}
            iridescenceIOR={1.32}
            envMapIntensity={1.65}
            flatShading
          />
        </mesh>

        {/* 2. Brushed Obsidian Structural Lattice Cage */}
        <mesh scale={1.006}>
          <icosahedronGeometry args={[4.6, 1]} />
          <meshPhysicalMaterial
            ref={latticeMatRef}
            color="#1e293b"
            metalness={0.92}
            roughness={0.18}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            emissive="#f5c542"
            emissiveIntensity={0.25}
            wireframe
            transparent
            opacity={0.42}
          />
        </mesh>

        {/* 3. Inner Luminescent Cyan Quantum Tesseract (Selective HDR Bloom > 1.0) */}
        <mesh ref={innerCoreRef}>
          <octahedronGeometry args={[2.85, 0]} />
          <meshPhysicalMaterial
            ref={innerMatRef}
            color="#38BDF8"
            emissive="#0ea5e9"
            emissiveIntensity={2.2}
            toneMapped={false}
            metalness={0.22}
            roughness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            transmission={0.3}
            thickness={1.2}
            ior={1.52}
            transparent
            opacity={0.92}
          />
        </mesh>

        {/* 4. Counter-Rotating Precision Gyroscopic Gimbal Rings */}
        <group ref={gimbalGroupRef}>
          {GIMBAL_RING_CONFIGS.map((conf, idx) => (
            <group key={idx} rotation={[conf.rotX, conf.rotY, conf.rotZ]}>
              <mesh>
                <torusGeometry args={[conf.radius, conf.tube, 24, 96]} />
                <meshPhysicalMaterial
                  color={conf.color}
                  metalness={0.98}
                  roughness={0.11}
                  clearcoat={1.0}
                  clearcoatRoughness={0.05}
                  envMapIntensity={1.85}
                />
              </mesh>
              <mesh position={[conf.radius, 0, 0]}>
                <sphereGeometry args={[0.16, 16, 16]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  emissive={conf.color}
                  emissiveIntensity={2.5}
                  toneMapped={false}
                  roughness={0.1}
                  metalness={0.1}
                />
              </mesh>
            </group>
          ))}
        </group>

        {/* 5. Stochastic Monte Carlo Jump-Diffusion Trajectories */}
        {trajectoryGeometries.map((item, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              vectorRefs.current[idx] = el;
            }}
            geometry={item.geo}
          >
            <meshPhysicalMaterial
              ref={(el) => {
                vectorMatRefs.current[idx] = el;
              }}
              color={item.isGold ? '#F5D061' : '#10B981'}
              emissive={item.isGold ? '#f59e0b' : '#10b981'}
              emissiveIntensity={0.45}
              toneMapped={false}
              metalness={0.85}
              roughness={0.16}
              clearcoat={1.0}
              clearcoatRoughness={0.08}
              transparent
              opacity={0.62}
            />
          </mesh>
        ))}
      </group>
      </Float>
    </>
  );
};

const StaticHeroStudioStage = React.memo(() => (
  <>
    <color attach="background" args={['#05080f']} />
    <StudioEnvironment intensity={1.15} />
    <Sparkles
      count={110}
      scale={[22, 12, 16]}
      size={2.1}
      speed={0.35}
      opacity={0.72}
      color="#F5D061"
    />
    <Sparkles
      count={45}
      scale={[20, 11, 14]}
      size={1.6}
      speed={0.28}
      opacity={0.55}
      color="#38BDF8"
    />
    <StudioPostProcessing
      bloomIntensity={0.4}
      luminanceThreshold={1}
      vignetteDarkness={0.62}
      noiseOpacity={0.02}
    />
  </>
));

export const HeroQuantumCoreMount: React.FC<{ container: HTMLElement }> = ({ container }) => {
  const hostRef = useRef<HTMLElement>(container);
  const { hasActivated, isVisible } = useSceneVisibility(hostRef);

  const dragState = useRef({
    isDragging: false,
    prevX: 0,
    prevY: 0,
    targetRotX: 0.14,
    targetRotY: 0.25,
    hoverX: 0,
    hoverY: 0,
  });

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragState.current;
      if (drag.isDragging) {
        drag.targetRotY += (e.clientX - drag.prevX) * 0.01;
        drag.targetRotX += (e.clientY - drag.prevY) * 0.01;
        drag.prevX = e.clientX;
        drag.prevY = e.clientY;
      } else {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          drag.hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          drag.hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        }
      }
    };

    const onPointerUp = () => {
      dragState.current.isDragging = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      dragState.current.isDragging = true;
      dragState.current.prevX = e.clientX;
      dragState.current.prevY = e.clientY;
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [container]);

  if (!hasActivated) return null;

  return (
    <Canvas
      frameloop={isVisible ? 'always' : 'never'}
      dpr={[1, 2]}
      camera={{ position: [0, 0, 21.5], fov: 40, near: 0.1, far: 150 }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 'inherit' }}
    >
      <StaticHeroStudioStage />
      <QuantumCoreRig dragState={dragState} />
    </Canvas>
  );
};
