import { createPendulum, PendulumInstance, PendulumOptions } from './pendulumEngine';

const AUREUS_COLORS = {
  bg: '#07090f',
  ink: '#8a7028',
  paper: '#fff8f1',
  tile: '#f0c14b',
  bg2: '#f5c542',
};

const DESKTOP_QUESTIONS = [
  { text: 'Need gold alpha?', link: '#symphony-studio' },
  { text: 'Tired of losses?', link: '#genesis' },
  { text: 'Need 0.38ms MT5?', link: '#architectural-specs' },
  { text: 'Want live proof?', link: '#performance-backtest' },
  { text: 'Need risk shield?', link: '#non-custodial-security' },
  { text: 'Want AI trading?', link: '#war-room' },
];

const MOBILE_QUESTIONS = [
  { text: 'Need gold alpha?', link: '#opal-tab:sessions' },
  { text: 'Want live proof?', link: '#opal-tab:market' },
  { text: 'Need AI co-pilot?', link: '#opal-tab:jarvis' },
  { text: 'Need risk shield?', link: '#opal-panel-shield' },
  { text: 'Ready to trade?', link: '#opal-tab:vault' },
];

function navigateFromPendulum(href: string): void {
  if (!href || href === '#') return;

  if (href.startsWith('#opal-tab:')) {
    const tab = href.slice('#opal-tab:'.length);
    if (window.switchOpalTab) {
      window.switchOpalTab(tab);
    }
    return;
  }

  if (href.startsWith('#')) {
    const target = document.getElementById(href.slice(1)) || document.querySelector<HTMLElement>(href);
    if (target) {
      if (window.aureusScrollTo) {
        window.aureusScrollTo(target, { offset: href === '#overview' ? 0 : -76 });
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
  }

  window.location.href = href;
}

export function initPendulumHeroes(): void {
  const instances = new Set<PendulumInstance>();
  let wipeEnabled = false;

  const syncToggleButtons = () => {
    document.querySelectorAll<HTMLButtonElement>('[data-pendulum-wipe-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(wipeEnabled));
      const label = btn.querySelector<HTMLElement>('[data-pendulum-wipe-label]');
      if (label) {
        label.textContent = wipeEnabled ? 'Obsidian Mode' : 'Gold Wipe';
      }
    });
  };

  const setWipe = (enabled: boolean) => {
    wipeEnabled = enabled;
    instances.forEach((inst) => inst.update({ wipe: wipeEnabled }));
    syncToggleButtons();
  };

  const mountLazyWhenVisible = (id: string, options: Partial<PendulumOptions>) => {
    const el = document.getElementById(id);
    if (!el || el.dataset.pendulumMounted === 'true') return;
    el.dataset.pendulumMounted = 'true';

    let mountedInstance: PendulumInstance | null = null;
    const ensureMounted = () => {
      if (mountedInstance) return;
      if (el.clientWidth >= 10 && el.clientHeight >= 10) {
        mountedInstance = createPendulum(el, {
          ...options,
          wipe: wipeEnabled,
          onNavigate: (href) => navigateFromPendulum(href),
        });
        instances.add(mountedInstance);
      }
    };

    ensureMounted();
    if (!mountedInstance) {
      const ro = new ResizeObserver(() => {
        ensureMounted();
        if (mountedInstance) ro.disconnect();
      });
      ro.observe(el);
    }
  };

  mountLazyWhenVisible('overview', {
    questions: DESKTOP_QUESTIONS,
    answer: 'We got you.',
    answerLink: '#quantum-overview',
    colors: AUREUS_COLORS,
    logo: 'assets/aurelius-pendulum-mark.svg',
    letters: 'DA',
    speed: 1,
    tileScale: 1,
    uppercase: true,
  });

  mountLazyWhenVisible('opal-pendulum-hero', {
    questions: MOBILE_QUESTIONS,
    answer: 'We got you.',
    answerLink: '#opal-hero-stage',
    colors: AUREUS_COLORS,
    logo: 'assets/aurelius-pendulum-mark.svg',
    letters: 'DA',
    speed: 1,
    tileScale: 1,
    uppercase: true,
  });

  document.querySelectorAll<HTMLButtonElement>('[data-pendulum-wipe-toggle]').forEach((btn) => {
    if (btn.dataset.wipeBound) return;
    btn.dataset.wipeBound = 'true';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setWipe(!wipeEnabled);
    });
  });

  document.querySelectorAll<HTMLAnchorElement>('[data-pendulum-scroll-link]').forEach((link) => {
    if (link.dataset.scrollBound) return;
    link.dataset.scrollBound = 'true';
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href') || '';
      if (href.startsWith('#')) {
        e.preventDefault();
        navigateFromPendulum(href);
      }
    });
  });

  syncToggleButtons();

  if (window.AureusWeb3D) {
    window.AureusWeb3D.pendulum = {
      setWipe,
      toggleWipe: () => {
        setWipe(!wipeEnabled);
        return wipeEnabled;
      },
      isWipeEnabled: () => wipeEnabled,
    };
  }
}
