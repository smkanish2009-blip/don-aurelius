import React from 'react';
import { EffectComposer, Bloom, Vignette, Noise, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

interface StudioPostProcessingProps {
  bloomIntensity?: number;
  luminanceThreshold?: number;
  vignetteDarkness?: number;
  noiseOpacity?: number;
  multisampling?: number;
}

/**
 * Awwwards-grade HDR postprocessing pipeline:
 * Selective HDR Bloom (threshold=1, intensity=0.4) -> ACES Filmic ToneMapping -> Vignette -> 35mm Film Grain.
 */
export const StudioPostProcessing: React.FC<StudioPostProcessingProps> = React.memo(({
  bloomIntensity = 0.4,
  luminanceThreshold = 1,
  vignetteDarkness = 0.65,
  noiseOpacity = 0.02,
  multisampling = 4,
}) => (
  <EffectComposer multisampling={multisampling}>
    <Bloom
      luminanceThreshold={luminanceThreshold}
      mipmapBlur
      luminanceSmoothing={0.22}
      intensity={bloomIntensity}
    />
    <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    <Vignette eskil={false} offset={0.22} darkness={vignetteDarkness} />
    <Noise opacity={noiseOpacity} />
  </EffectComposer>
));
