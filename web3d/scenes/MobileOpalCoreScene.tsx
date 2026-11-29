import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { getNormalizedCursor } from '../bridge';
import { StudioEnvironment } from '../components/StudioEnvironment';
import { StudioPostProcessing } from '../components/StudioPostProcessing';
import { useSceneVisibility } from '../hooks/useVisibility';

interface MobileRigProps {
  dragState: React.MutableRefObject<{
    isDragging: boolean;
    prevX: number;
    prevY: number;
    targetRotX: number;
    targetRotY: number;
  }>;
}

const StaticMobileStudioStage = React.memo(() => (
  <>
    <color attach="background" args={['#04060a']} />
    <StudioEnvironment intensity={1.25} />
    <Sparkles count={40} scale={[4, 2.6, 3]} size={1.6} speed={0.3} opacity={0.65} color="#f5d061" />
    <StudioPostProcessing
      bloomIntensity={0.4}
      luminanceThreshold={1}
      vignetteDarkness={0.68}
      noiseOpacity={0.02}
      multisampling={0}
    />
  </>
));

const MobileOpalRig: React.FC<MobileRigProps> = ({ dragState }) => {
  const monolithGroupRef = useRef<THREE.Group>(null);
  const innerCrystalRef = useRef<THREE.Mesh>(null);
  const goldOrbitRef = useRef<THREE.Mesh>(null);
  const cyanHaloRef = useRef<THREE.Mesh>(null);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = 1 - Math.exp(-5.5 * dt);
    const t = clock.getElapsedTime();
    const drag = dragState.current;
    const cursor = getNormalizedCursor();

    if (!drag.isDragging) {
      drag.targetRotY += 0.006;
    }

    if (monolithGroupRef.current) {
      const goalX = drag.targetRotX - cursor.y * 0.25;
      const goalY = drag.targetRotY + cursor.x * 0.35;
      monolithGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        monolithGroupRef.current.rotation.x,
        goalX,
        damp
      );
      monolithGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        monolithGroupRef.current.rotation.y,
        goalY,
        damp
      );
    }

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, cursor.x * 0.35, damp);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, cursor.y * 0.22, damp);
    camera.lookAt(0, 0, 0);

    if (innerCrystalRef.current) {
      innerCrystalRef.current.rotation.y += 0.022;
      innerCrystalRef.current.rotation.x -= 0.015;
    }

    if (goldOrbitRef.current) {
      goldOrbitRef.current.rotation.z += 0.012;
      goldOrbitRef.current.rotation.x = Math.PI / 2.8 + Math.sin(t * 0.8) * 0.14;
    }

    if (cyanHaloRef.current) {
      cyanHaloRef.current.rotation.z -= 0.016;
    }
  });

  return (
    <>
      <StaticMobileStudioStage />

      <directionalLight position={[3, 5, 4]} color="#FFE58F" intensity={2.2} />
      <directionalLight position={[-4, -2, -3]} color="#00f2ff" intensity={1.4} />

      <Float
        speed={1.85}
        rotationIntensity={0.4}
        floatIntensity={0.42}
        floatingRange={[-0.08, 0.08]}
      >
        <group ref={monolithGroupRef}>
        {/* Beveled Smoked Obsidian Monolith Vault (Rounded bevels catch crisp HDRI studio streaks) */}
        <RoundedBox args={[1.48, 1.48, 1.48]} radius={0.15} smoothness={6}>
          <meshPhysicalMaterial
            color="#070a12"
            metalness={0.78}
            roughness={0.07}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            ior={1.58}
            reflectivity={1.0}
            envMapIntensity={1.9}
            transparent
            opacity={0.86}
          />
        </RoundedBox>

        {/* Brushed 24K Gold Corner Chamfer Cage */}
        <mesh>
          <boxGeometry args={[1.51, 1.51, 1.51]} />
          <meshPhysicalMaterial
            color="#f5c542"
            metalness={1.0}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            wireframe
            transparent
            opacity={0.42}
          />
        </mesh>

        {/* Inner Levitating 24K Sovereign Gold Core (HDR Emissive for subtle Studio Bloom) */}
        <mesh ref={innerCrystalRef}>
          <octahedronGeometry args={[0.58, 0]} />
          <meshPhysicalMaterial
            color="#ffd700"
            emissive="#f5b82e"
            emissiveIntensity={1.85}
            toneMapped={false}
            metalness={0.95}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        </mesh>

        {/* Sculpted Equatorial 24K Gold Bullion Gimbal */}
        <mesh ref={goldOrbitRef} rotation={[Math.PI / 2.8, 0.3, 0]}>
          <torusGeometry args={[1.18, 0.032, 20, 72]} />
          <meshPhysicalMaterial
            color="#f5d061"
            metalness={1.0}
            roughness={0.1}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            envMapIntensity={2.1}
          />
        </mesh>

        {/* Titanium Cyan Telemetry Ring */}
        <mesh ref={cyanHaloRef} rotation={[-Math.PI / 3.2, -0.4, 0]}>
          <torusGeometry args={[1.32, 0.016, 16, 64]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#00f2ff"
            emissiveIntensity={2.2}
            toneMapped={false}
            metalness={0.6}
            roughness={0.15}
            clearcoat={1.0}
          />
        </mesh>
      </group>
      </Float>
    </>
  );
};

export const MobileOpalCoreMount: React.FC<{ container: HTMLElement }> = ({ container }) => {
  const hostRef = useRef<HTMLElement>(container);
  const { hasActivated, isVisible } = useSceneVisibility(hostRef);

  const dragState = useRef({
    isDragging: false,
    prevX: 0,
    prevY: 0,
    targetRotX: 0.28,
    targetRotY: 0.42,
  });

  // Hide static 2D poster cleanly once the studio R3F canvas activates
  useEffect(() => {
    if (!hasActivated) return;
    const poster = document.getElementById('aureus-3d-poster');
    if (poster) {
      poster.style.opacity = '0';
      poster.style.pointerEvents = 'none';
    }
  }, [hasActivated]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      dragState.current.isDragging = true;
      dragState.current.prevX = e.clientX;
      dragState.current.prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.current.isDragging) return;
      const dx = e.clientX - dragState.current.prevX;
      const dy = e.clientY - dragState.current.prevY;
      dragState.current.targetRotY += dx * 0.013;
      dragState.current.targetRotX += dy * 0.013;
      dragState.current.prevX = e.clientX;
      dragState.current.prevY = e.clientY;
    };

    const onPointerUp = () => {
      dragState.current.isDragging = false;
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (!dragState.current.isDragging && e.gamma !== null && e.beta !== null) {
        dragState.current.targetRotY = (e.gamma / 45) * 0.65;
        dragState.current.targetRotX = ((e.beta - 45) / 45) * 0.65;
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('deviceorientation', onOrientation, { passive: true });

    return () => {
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, [container]);

  if (!hasActivated) return null;

  return (
    <Canvas
      frameloop={isVisible ? 'always' : 'never'}
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 3.85], fov: 44, near: 0.1, far: 50 }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      onCreated={() => {
        const poster = document.getElementById('aureus-3d-poster');
        if (poster) {
          poster.style.opacity = '0';
          poster.style.pointerEvents = 'none';
        }
      }}
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 'inherit' }}
    >
      <MobileOpalRig dragState={dragState} />
    </Canvas>
  );
};
