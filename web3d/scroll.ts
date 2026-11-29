import Lenis from 'lenis';
import { setScrollDynamics } from './bridge';

let activeLenis: Lenis | null = null;

/**
 * Initializes global Lenis smooth inertial scrolling across the entire website,
 * while preventing wheel hijacking inside interactive WebGL globe zoom & active modals.
 */
export function initGlobalLenis(): Lenis | null {
  if (typeof window === 'undefined') return null;
  if (activeLenis) return activeLenis;

  try {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.15,
      anchors: {
        offset: -76,
      },
      allowNestedScroll: true,
      prevent: (node: HTMLElement) =>
        Boolean(
          node.closest(
            '#cockpit-webgl-canvas, .sovereign-modal-overlay.active, #sovereign-legal-modal.active, #commercial-license-modal.active'
          )
        ),
    });

    activeLenis = lenis;
    window.lenisInstance = lenis;

    const scrollProgressBar = document.getElementById('scroll-progress');
    const dock = document.querySelector('.opal-floating-dock');
    let lastScrollY = window.scrollY || 0;

    lenis.on('scroll', ({ scroll, limit, velocity, progress }) => {
      setScrollDynamics({ scroll, limit, progress, velocity });

      if (scrollProgressBar) {
        scrollProgressBar.style.transform = `scaleX(${Math.max(0, Math.min(1, progress))})`;
      }

      if (dock) {
        if (scroll > 120 && scroll > lastScrollY + 8) {
          dock.classList.add('dock-hidden');
        } else if (scroll < lastScrollY - 6 || scroll < 60) {
          dock.classList.remove('dock-hidden');
        }
      }
      lastScrollY = scroll;
    });

    const scrollHelper = (
      target: string | number | HTMLElement,
      options?: { offset?: number; duration?: number; immediate?: boolean }
    ) => {
      lenis.scrollTo(target, {
        offset: options?.offset ?? -76,
        duration: options?.duration ?? 1.2,
        immediate: options?.immediate ?? false,
      });
    };

    window.aureusScrollTo = scrollHelper;
    if (window.AureusWeb3D) {
      window.AureusWeb3D.scrollTo = scrollHelper;
    }

    return lenis;
  } catch (err) {
    console.warn('Lenis smooth scroll initialization fallback to native scroll:', err);
    return null;
  }
}
