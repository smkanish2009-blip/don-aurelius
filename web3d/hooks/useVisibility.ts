import { useEffect, useState, RefObject } from 'react';

export interface VisibilityState {
  hasActivated: boolean;
  isVisible: boolean;
}

function measureVisibleInDom(el: HTMLElement): { hasLayout: boolean; inView: boolean } {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const hasRects = el.getClientRects().length > 0;
  const hasLayout =
    hasRects &&
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    rect.width > 10 &&
    rect.height > 10;

  if (!hasLayout) {
    return { hasLayout: false, inView: false };
  }

  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  const inView =
    rect.bottom >= -160 &&
    rect.top <= vh + 160 &&
    rect.right >= -120 &&
    rect.left <= vw + 120;

  return { hasLayout: true, inView };
}

/**
 * Tracks whether a 3D container has real layout dimensions and is visible in the viewport.
 * Combines synchronous bounding-rect checks with observers so view switches and scrolls activate cleanly.
 */
export function useSceneVisibility(
  containerRef: RefObject<HTMLElement | null>,
  extraActiveFlag = true
): VisibilityState {
  const [inViewport, setInViewport] = useState(false);
  const [hasLayout, setHasLayout] = useState(false);
  const [hasActivated, setHasActivated] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncState = () => {
      const { hasLayout: l, inView } = measureVisibleInDom(el);
      setHasLayout(l);
      setInViewport(inView);
    };

    syncState();

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { hasLayout: l, inView } = measureVisibleInDom(el);
        setHasLayout(l);
        setInViewport(entry.isIntersecting || inView);
      },
      { threshold: 0.01, rootMargin: '160px 0px' }
    );
    io.observe(el);

    const ro = new ResizeObserver(syncState);
    ro.observe(el);

    const mo = new MutationObserver(() => {
      syncState();
      // Re-measure one frame later after responsive CSS class toggles settle
      requestAnimationFrame(syncState);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    mo.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });

    window.addEventListener('scroll', syncState, { passive: true });
    window.addEventListener('resize', syncState, { passive: true });

    return () => {
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', syncState);
      window.removeEventListener('resize', syncState);
    };
  }, [containerRef]);

  const isVisible = inViewport && hasLayout && extraActiveFlag;

  useEffect(() => {
    if (isVisible && !hasActivated) {
      setHasActivated(true);
    }
  }, [isVisible, hasActivated]);

  return { hasActivated, isVisible };
}
