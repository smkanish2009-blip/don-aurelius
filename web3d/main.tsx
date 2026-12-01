import React from 'react';
import { createRoot } from 'react-dom/client';
import { initGlobalCursorTracking, publishGlobalBridge } from './bridge';
import { initGlobalLenis } from './scroll';
import { ImperialCoinHeroMount } from './scenes/ImperialCoinHeroScene';
import { TacticalEarthMount } from './scenes/TacticalEarthScene';
import { initScrollChoreography } from './interactions/scrollChoreography';
import { initBentoMicroCharts } from './interactions/bentoMicroCharts';
import { initLiveTerminal } from './interactions/terminalEngine';
import { initSiteControllers } from './interactions/siteControllers';

publishGlobalBridge();
initGlobalCursorTracking();

function bootStudioExperience(): void {
  initGlobalLenis();

  // 1. Imperial Aureus Coin 3D WebGL Hero (#imperial-coin-canvas)
  const heroCoinContainer = document.getElementById('imperial-coin-canvas');
  if (heroCoinContainer && !heroCoinContainer.dataset.r3fMounted) {
    heroCoinContainer.dataset.r3fMounted = 'true';
    createRoot(heroCoinContainer).render(<ImperialCoinHeroMount container={heroCoinContainer} />);
  }

  // 2. War Room 3D Tactical Earth Globe (#cockpit-webgl-canvas)
  const earthContainer = document.getElementById('cockpit-webgl-canvas');
  if (earthContainer && !earthContainer.dataset.r3fMounted) {
    earthContainer.dataset.r3fMounted = 'true';
    createRoot(earthContainer).render(<TacticalEarthMount container={earthContainer} />);
  }

  // 3. GSAP ScrollTrigger Choreography, SVG Pipeline Pulses & 3D Card Tilt Physics
  initScrollChoreography();

  // 4. Live Bento Grid Micro-Charts
  initBentoMicroCharts();

  // 5. Simulated Live Spot Execution Terminal (BTC/USDT, ETH/USDT, XAU/USD)
  initLiveTerminal();

  // 6. Preserved Institutional Flows (War Room, Kelly Calculator, Backtest Scrubber, Modals, Form)
  initSiteControllers();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootStudioExperience);
} else {
  bootStudioExperience();
}
