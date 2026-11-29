import React, { Component, ReactNode, Suspense } from 'react';
import { Environment, Lightformer } from '@react-three/drei';

interface StudioEnvProps {
  intensity?: number;
  useLocalHdri?: boolean;
}

class HdriErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Procedural HDR studio lightformer rig matching high-contrast dark obsidian + 24K gold photography.
 * Also serves as an instant zero-network Suspense/error fallback.
 */
export const ProceduralStudioEnvironment: React.FC<{ intensity?: number }> = ({
  intensity = 1.15,
}) => (
  <Environment resolution={256} frames={1} environmentIntensity={intensity}>
    <color attach="background" args={['#05070c']} />
    {/* Overhead circular studio softbox */}
    <Lightformer
      form="ring"
      intensity={3.4}
      color="#fff8ea"
      scale={12}
      position={[0, 9, 0]}
      rotation={[Math.PI / 2, 0, 0]}
    />
    {/* Crisp cool specular key strip (sharp vertical highlight on gold & obsidian bevels) */}
    <Lightformer
      form="rect"
      intensity={5.8}
      color="#ffffff"
      scale={[2.6, 14, 1]}
      position={[-8, 6, 7]}
      target={[0, 0, 0]}
    />
    {/* Warm Imperial 24K Gold key panel */}
    <Lightformer
      form="rect"
      intensity={5.2}
      color="#ffd76a"
      scale={[6, 11, 1]}
      position={[9, 5, 6]}
      target={[0, 0, 0]}
    />
    {/* Cool Titanium institutional rim kicker */}
    <Lightformer
      form="rect"
      intensity={3.6}
      color="#38bdf8"
      scale={[9, 2.5, 1]}
      position={[-7, -4, -9]}
      target={[0, 0, 0]}
    />
    {/* Secondary amber back edge catch */}
    <Lightformer
      form="rect"
      intensity={2.8}
      color="#d4a017"
      scale={[7, 2.5, 1]}
      position={[7, -3, -8]}
      target={[0, 0, 0]}
    />
    {/* Controlled obsidian floor bounce */}
    <Lightformer
      form="circle"
      intensity={0.75}
      color="#101829"
      scale={18}
      position={[0, -9, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
    />
  </Environment>
);

/**
 * Studio HDRI Environment Rig: loads local studio HDRI via drei's <Environment>
 * with immediate Lightformer studio fallback during load or on restricted file:// origins.
 */
export const StudioEnvironment: React.FC<StudioEnvProps> = React.memo(({
  intensity = 1.0,
  useLocalHdri = true,
}) => {
  if (!useLocalHdri) {
    return <ProceduralStudioEnvironment intensity={intensity} />;
  }

  return (
    <HdriErrorBoundary fallback={<ProceduralStudioEnvironment intensity={intensity} />}>
      <Suspense fallback={<ProceduralStudioEnvironment intensity={intensity} />}>
        <Environment
          files="./assets/hdri/studio_small_03_1k.hdr"
          environmentIntensity={intensity}
        />
      </Suspense>
    </HdriErrorBoundary>
  );
});
