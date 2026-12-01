import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getScrollDynamics } from '../bridge';

gsap.registerPlugin(ScrollTrigger);

interface PipelineStepDetail {
  step: string;
  tag: string;
  title: string;
  latency: string;
  throughput: string;
  summary: string;
  metrics: { label: string; value: string; accent?: 'gold' | 'emerald' }[];
}

const PIPELINE_STEPS: Record<string, PipelineStepDetail> = {
  '1': {
    step: '01',
    tag: 'INGESTION LAYER',
    title: 'Market Ingestion & Vision Encoding',
    latency: '0.11 ms',
    throughput: '42,000 ticks/s',
    summary:
      'Streams sub-second orderbook depth, inverted DXY / US10Y Treasury macro yields, and Project Eagle-Eye computer-vision candlestick matrices into unified state tensors.',
    metrics: [
      { label: 'VISUAL ENCODER', value: 'Gemini Multimodal CV', accent: 'gold' },
      { label: 'CRISIS FILTER', value: 'Global Sentinel GPI', accent: 'emerald' },
      { label: 'ORDERBOOK DEPTH', value: 'L2 Aggregated', accent: 'gold' },
    ],
  },
  '2': {
    step: '02',
    tag: 'COGNITIVE COUNCIL',
    title: 'AI Neural Execution & Monte Carlo',
    latency: '0.18 ms',
    throughput: '1,000 paths/tick',
    summary:
      'Project Quantum Twin executes 1,000 Merton jump-diffusion simulations while Hawk, Radar, Predator, and Inquisitor vote under a strict 3/4 supermajority gate.',
    metrics: [
      { label: 'SURVIVAL THRESHOLD', value: '99.4% Confidence', accent: 'emerald' },
      { label: 'SIZING FORMULA', value: 'Quarter-Kelly (f*/4)', accent: 'gold' },
      { label: 'RED-TEAM VETO', value: 'Agent Inquisitor', accent: 'emerald' },
    ],
  },
  '3': {
    step: '03',
    tag: 'SETTLEMENT BRIDGE',
    title: 'Deterministic Spot Order Routing',
    latency: '0.09 ms',
    throughput: '0.38 ms End-to-End',
    summary:
      'Zero-leverage spot orders route across encrypted MetaTrader 5 IPC bridges or exchange spot keys with stealth trailing stops and atomic SQLite WORM logging.',
    metrics: [
      { label: 'CUSTODY MODEL', value: 'Non-Custodial Broker', accent: 'gold' },
      { label: 'DAILY RISK CAP', value: '<= 2.0% Hard Limit', accent: 'emerald' },
      { label: 'EXECUTION MODE', value: 'Zero-Leverage Spot', accent: 'gold' },
    ],
  },
};

export function initScrollChoreography(): () => void {
  const cleanups: (() => void)[] = [];
  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Connect Lenis velocity & scroll updates cleanly to ScrollTrigger
  if (window.lenisInstance && typeof window.lenisInstance.on === 'function') {
    const onLenisScroll = () => ScrollTrigger.update();
    window.lenisInstance.on('scroll', onLenisScroll);
    cleanups.push(() => {
      window.lenisInstance?.off('scroll', onLenisScroll);
    });
  }

  // Hero Choreographed Entrance
  const heroItems = document.querySelectorAll<HTMLElement>('.hero-choreo');
  if (heroItems.length > 0 && !reducedMotion) {
    gsap.fromTo(
      heroItems,
      { y: 26, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform',
      }
    );
  }

  // Section Reveal Choreography (placed on outer wrappers so 3D tilt transforms stay isolated)
  if (!reducedMotion) {
    document.querySelectorAll<HTMLElement>('[data-gsap-reveal-group]').forEach((group) => {
      const children = group.querySelectorAll<HTMLElement>('[data-gsap-reveal]');
      if (!children.length) return;
      const tween = gsap.fromTo(
        children,
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.78,
          stagger: 0.085,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: group,
            start: 'top 82%',
            once: true,
          },
        }
      );
      cleanups.push(() => tween.kill());
    });
  }

  // Interactive 3-Step Pipeline Scroll Scrub + SVG Data Pulses
  const pipelineSection = document.getElementById('pipeline');
  const pipelineCards = document.querySelectorAll<HTMLElement>('[data-pipeline-step]');
  const progressBar = document.getElementById('pipeline-svg-progress');
  const detailPanel = document.getElementById('pipeline-telemetry-detail');

  const activatePipelineStep = (stepKey: string) => {
    pipelineCards.forEach((card) => {
      const isMatch = card.getAttribute('data-pipeline-step') === stepKey;
      card.classList.toggle('is-active', isMatch);
      card.setAttribute('aria-pressed', String(isMatch));
    });

    const data = PIPELINE_STEPS[stepKey];
    if (data && detailPanel) {
      detailPanel.innerHTML = `
        <div class="pipeline-detail-head">
          <span class="pipeline-detail-tag">STAGE ${data.step} // ${data.tag}</span>
          <div class="pipeline-detail-badges">
            <span class="mono-pill gold">${data.latency}</span>
            <span class="mono-pill emerald">${data.throughput}</span>
          </div>
        </div>
        <h4 class="pipeline-detail-title">${data.title}</h4>
        <p class="pipeline-detail-desc">${data.summary}</p>
        <div class="pipeline-detail-metrics">
          ${data.metrics
            .map(
              (m) => `
            <div class="p-metric-cell">
              <span class="p-metric-lbl">${m.label}</span>
              <span class="p-metric-val ${m.accent || ''}">${m.value}</span>
            </div>`
            )
            .join('')}
        </div>
      `;
    }
  };

  if (pipelineCards.length > 0) {
    pipelineCards.forEach((card) => {
      const key = card.getAttribute('data-pipeline-step') || '1';
      const onSelect = () => activatePipelineStep(key);
      card.addEventListener('click', onSelect);
      card.addEventListener('mouseenter', onSelect);
      cleanups.push(() => {
        card.removeEventListener('click', onSelect);
        card.removeEventListener('mouseenter', onSelect);
      });
    });
    activatePipelineStep('1');
  }

  if (pipelineSection && progressBar && !reducedMotion) {
    const st = ScrollTrigger.create({
      trigger: pipelineSection,
      start: 'top 68%',
      end: 'bottom 58%',
      scrub: 0.45,
      onUpdate: (self) => {
        const p = Math.max(0, Math.min(1, self.progress));
        progressBar.setAttribute('stroke-dashoffset', String((1 - p) * 100));
        if (p < 0.34) activatePipelineStep('1');
        else if (p < 0.72) activatePipelineStep('2');
        else activatePipelineStep('3');
      },
    });
    cleanups.push(() => st.kill());
  }

  // Smooth SVG Pipeline Pulse Packet Motion along Horizontal / Vertical Trace
  const pulseDots = document.querySelectorAll<SVGCircleElement>('[data-pipeline-pulse]');
  let pulseRaf = 0;
  let pulseVisible = false;

  if (pipelineSection && pulseDots.length > 0 && !reducedMotion) {
    const io = new IntersectionObserver(
      ([entry]) => {
        pulseVisible = entry.isIntersecting;
        if (pulseVisible && !pulseRaf) {
          pulseRaf = requestAnimationFrame(animatePulses);
        }
      },
      { threshold: 0.05 }
    );
    io.observe(pipelineSection);
    cleanups.push(() => io.disconnect());
  }

  const animatePulses = (now: number) => {
    pulseRaf = 0;
    if (!pulseVisible) return;
    const t = now * 0.00042;
    const scrollBoost = Math.min(0.25, Math.abs(getScrollDynamics().velocity) * 0.006);
    pulseDots.forEach((dot, idx) => {
      const u = (t + idx * 0.33 + scrollBoost) % 1;
      const x = 60 + u * 880;
      const arc = Math.sin(u * Math.PI * 2) * 14;
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', (32 + arc).toFixed(1));
      const edgeFade = Math.sin(u * Math.PI);
      dot.setAttribute('opacity', Math.max(0.15, edgeFade).toFixed(2));
    });
    pulseRaf = requestAnimationFrame(animatePulses);
  };
  cleanups.push(() => cancelAnimationFrame(pulseRaf));

  // Interactive 3D Perspective Tilt + Internal Light Glare on Cards
  const finePointer =
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer && !reducedMotion) {
    document.querySelectorAll<HTMLElement>('.imperial-tilt-card').forEach((card) => {
      const onMove = (e: MouseEvent) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const rotY = (px - 0.5) * 9.0;
        const rotX = (0.5 - py) * 9.0;
        card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
        card.style.transform = `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(4px)`;
        card.classList.add('is-tilting');
      };

      const onLeave = () => {
        card.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)';
        card.classList.remove('is-tilting');
      };

      card.addEventListener('mousemove', onMove, { passive: true });
      card.addEventListener('mouseleave', onLeave, { passive: true });
      cleanups.push(() => {
        card.removeEventListener('mousemove', onMove);
        card.removeEventListener('mouseleave', onLeave);
      });
    });
  }

  // Refresh ScrollTrigger once fonts finish settling
  document.fonts?.ready.then(() => {
    ScrollTrigger.refresh();
  });

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
