export type HeroMode = 'CORE' | 'VECTORS' | 'WIREFRAME' | 'GIMBAL';
export type EarthViewMode = 'satellite' | 'night';

export interface BullionHub {
  name: string;
  lat: number;
  lon: number;
  status: string;
  spread: string;
  vol: string;
  color: string;
}

export const BULLION_HUBS: BullionHub[] = [
  { name: 'London LBMA', lat: 51.5074, lon: -0.1278, status: 'OPEN • HIGH LIQUIDITY', spread: '0.12 pips', vol: '$42.8B/day', color: '#f5c542' },
  { name: 'New York COMEX', lat: 40.7128, lon: -74.006, status: 'PRE-MARKET ACTIVE', spread: '0.18 pips', vol: '$38.2B/day', color: '#00f0ff' },
  { name: 'Zurich Vaults', lat: 47.3769, lon: 8.5417, status: 'SETTLEMENT LOCKED', spread: '0.08 pips', vol: '$19.5B/day', color: '#f5c542' },
  { name: 'Tokyo Asia Core', lat: 35.6762, lon: 139.6503, status: 'SESSION HARVESTED', spread: '0.24 pips', vol: '$22.1B/day', color: '#10b981' },
  { name: 'Shanghai SGE', lat: 31.2304, lon: 121.4737, status: 'PHYSICAL ARBITRAGE', spread: '+$14.20 premium', vol: '$26.4B/day', color: '#f5c542' },
  { name: 'Dubai DMCC', lat: 25.2048, lon: 55.2708, status: 'BULLION CLEARED', spread: '0.15 pips', vol: '$16.8B/day', color: '#00f0ff' },
  { name: 'Singapore SGX', lat: 1.3521, lon: 103.8198, status: 'ACTIVE CORRIDOR', spread: '0.16 pips', vol: '$14.2B/day', color: '#10b981' },
];

export interface HeroBridgeState {
  mode: HeroMode;
  chapterIndex: number;
  scrollRatio: number;
}

export interface EarthBridgeState {
  viewMode: EarthViewMode;
  autoRotate: boolean;
  activeHub: BullionHub;
  isCockpitGlobeTab: boolean;
  zoom: number;
}

type Listener<T> = (state: T) => void;

class Store<T> {
  private state: T;
  private listeners = new Set<Listener<T>>();

  constructor(initial: T) {
    this.state = initial;
  }

  get(): T {
    return this.state;
  }

  set(partial: Partial<T>): void {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn: Listener<T>): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const heroStore = new Store<HeroBridgeState>({
  mode: 'CORE',
  chapterIndex: 0,
  scrollRatio: 0,
});

export const earthStore = new Store<EarthBridgeState>({
  viewMode: 'satellite',
  autoRotate: true,
  activeHub: BULLION_HUBS[0],
  isCockpitGlobeTab: true,
  zoom: 25,
});

export interface EarthHostHooks {
  onCitySelect?: (hub: BullionHub) => void;
  playClick?: () => void;
  playSonar?: () => void;
  speak?: (text: string) => void;
}

const earthHooks: EarthHostHooks = {};

export function registerEarthHooks(hooks: EarthHostHooks): void {
  Object.assign(earthHooks, hooks);
}

export function getEarthHooks(): EarthHostHooks {
  return earthHooks;
}

export interface CursorState {
  x: number;
  y: number;
}

export interface ScrollDynamicsState {
  scroll: number;
  limit: number;
  progress: number;
  velocity: number;
}

const globalCursor: CursorState = { x: 0, y: 0 };
const scrollDynamics: ScrollDynamicsState = {
  scroll: 0,
  limit: 1,
  progress: 0,
  velocity: 0,
};

let cursorTrackingBound = false;

export function initGlobalCursorTracking(): void {
  if (cursorTrackingBound || typeof window === 'undefined') return;
  cursorTrackingBound = true;

  window.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      globalCursor.x = (e.clientX / vw) * 2 - 1;
      globalCursor.y = -((e.clientY / vh) * 2 - 1);
    },
    { passive: true }
  );

  document.documentElement.addEventListener(
    'mouseleave',
    () => {
      globalCursor.x = 0;
      globalCursor.y = 0;
    },
    { passive: true }
  );
}

export function getNormalizedCursor(): Readonly<CursorState> {
  return globalCursor;
}

export function setScrollDynamics(next: Partial<ScrollDynamicsState>): void {
  Object.assign(scrollDynamics, next);
}

export function getScrollDynamics(): Readonly<ScrollDynamicsState> {
  return scrollDynamics;
}

export interface PendulumBridgeApi {
  setWipe: (enabled: boolean) => void;
  toggleWipe: () => boolean;
  isWipeEnabled: () => boolean;
}

export interface AureusWeb3DApi {
  isReady: boolean;
  setHeroMode: (mode: HeroMode) => void;
  onHeroChapterChange: (chapterIndex: number, scrollRatio: number) => void;
  setEarthMode: (mode: EarthViewMode) => void;
  setEarthAutoRotate: (enabled: boolean) => void;
  getEarthAutoRotate: () => boolean;
  setCockpitGlobeTab: (active: boolean) => void;
  registerEarthHooks: (hooks: EarthHostHooks) => void;
  scrollTo?: (target: string | number | HTMLElement, options?: { offset?: number; duration?: number; immediate?: boolean }) => void;
  pendulum?: PendulumBridgeApi;
}

declare global {
  interface Window {
    AureusWeb3D?: AureusWeb3DApi;
    __AUREUS_R3F_ACTIVE__?: boolean;
    __aureusEarthHooks?: EarthHostHooks;
    __aureusPendingHeroState?: Partial<HeroBridgeState>;
    __aureusPendingEarthState?: Partial<EarthBridgeState>;
    lenisInstance?: import('lenis').default;
    aureusScrollTo?: (target: string | number | HTMLElement, options?: { offset?: number; duration?: number; immediate?: boolean }) => void;
    switchOpalTab?: (tabName: string) => void;
  }
}

export function publishGlobalBridge(): void {
  window.__AUREUS_R3F_ACTIVE__ = true;

  if (window.__aureusEarthHooks) {
    registerEarthHooks(window.__aureusEarthHooks);
  }
  if (window.__aureusPendingHeroState) {
    heroStore.set(window.__aureusPendingHeroState);
  }
  if (window.__aureusPendingEarthState) {
    earthStore.set(window.__aureusPendingEarthState);
  }

  window.AureusWeb3D = {
    isReady: true,
    setHeroMode: (mode) => heroStore.set({ mode }),
    onHeroChapterChange: (chapterIndex, scrollRatio) =>
      heroStore.set({ chapterIndex, scrollRatio }),
    setEarthMode: (viewMode) => earthStore.set({ viewMode }),
    setEarthAutoRotate: (autoRotate) => earthStore.set({ autoRotate }),
    getEarthAutoRotate: () => earthStore.get().autoRotate,
    setCockpitGlobeTab: (isCockpitGlobeTab) => earthStore.set({ isCockpitGlobeTab }),
    registerEarthHooks,
  };
}
