import React from 'react';
import { createRoot } from 'react-dom/client';
import { initGlobalCursorTracking, publishGlobalBridge } from './bridge';
import { initGlobalLenis } from './scroll';
import { HeroQuantumCoreMount } from './scenes/HeroQuantumCoreScene';
import { MobileOpalCoreMount } from './scenes/MobileOpalCoreScene';
import { TacticalEarthMount } from './scenes/TacticalEarthScene';
import { initPendulumHeroes } from './pendulum/initPendulumHeroes';

publishGlobalBridge();
initGlobalCursorTracking();

function bootStudioExperience(): void {
  initGlobalLenis();
  initPendulumHeroes();

  // 1. Desktop Hero Quantum Core (#stage-3d-canvas)
  const heroContainer = document.getElementById('stage-3d-canvas');
  if (heroContainer && !heroContainer.dataset.r3fMounted) {
    heroContainer.dataset.r3fMounted = 'true';
    createRoot(heroContainer).render(<HeroQuantumCoreMount container={heroContainer} />);
  }

  // 2. Mobile Opal Hero Obsidian Artifact (#aureus-3d-hero-canvas)
  const mobileContainer = document.getElementById('aureus-3d-hero-canvas');
  if (mobileContainer && !mobileContainer.dataset.r3fMounted) {
    mobileContainer.dataset.r3fMounted = 'true';
    createRoot(mobileContainer).render(<MobileOpalCoreMount container={mobileContainer} />);
  }

  // 3. War Room 3D Tactical Earth Globe (#cockpit-webgl-canvas)
  const earthContainer = document.getElementById('cockpit-webgl-canvas');
  if (earthContainer && !earthContainer.dataset.r3fMounted) {
    earthContainer.dataset.r3fMounted = 'true';
    createRoot(earthContainer).render(<TacticalEarthMount container={earthContainer} />);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootStudioExperience);
} else {
  bootStudioExperience();
}
