import * as THREE from 'three';

/*
 * PENDULUM — the swinging hero engine integrated into Don Aurelius.
 * Exact tuned physics, Three.js MeshPhysicalMaterial glossy beveled tile,
 * studio softbox PMREM reflections, polygon wiper clip-path synced with the cord,
 * and grab-and-throw pointer kinematics.
 */

export type PendulumQuestion = string | { text: string; link?: string };

export interface PendulumColors {
  bg: string;
  ink: string;
  paper: string;
  tile: string;
  bg2: string;
}

export interface PendulumOptions {
  questions: PendulumQuestion[];
  answer: string;
  answerLink: string;
  colors: PendulumColors;
  wipe: boolean;
  speed: number;
  tileScale: number;
  letters: string;
  logo: string;
  uppercase: boolean;
  onNavigate?: (href: string, label: string) => void;
}

export interface PendulumInstance {
  update(next?: Partial<PendulumOptions>): void;
  destroy(): void;
}

export const PENDULUM_DEFAULTS: PendulumOptions = {
  questions: [{ text: 'Need gold alpha?', link: '#symphony-studio' }],
  answer: 'We got you.',
  answerLink: '#quantum-overview',
  colors: {
    bg: '#07090f',
    ink: '#8a7028',
    paper: '#fff8f1',
    tile: '#f0c14b',
    bg2: '#f5c542',
  },
  wipe: false,
  speed: 1,
  tileScale: 1,
  letters: 'DA',
  logo: 'assets/aurelius-pendulum-mark.svg',
  uppercase: true,
};

interface NormalizedQuestion {
  text: string;
  link: string;
}

const normalizeQuestions = (qs: PendulumQuestion[]): NormalizedQuestion[] =>
  (qs || [])
    .map((q) => (typeof q === 'string' ? { text: q, link: '' } : { text: q.text || '', link: q.link || '' }))
    .filter((q) => q.text.trim().length > 0);

export function createPendulum(el: HTMLElement, options: Partial<PendulumOptions> = {}): PendulumInstance {
  let cfg: PendulumOptions = {
    ...PENDULUM_DEFAULTS,
    ...options,
    colors: { ...PENDULUM_DEFAULTS.colors, ...(options.colors || {}) },
  };

  const qSel = <T extends Element = HTMLElement>(s: string): T | null => el.querySelector<T>(s);
  const REDUCED = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lineQ = qSel<HTMLElement>('.pd-q');
  const lineA = qSel<HTMLElement>('.pd-a');
  const qText = qSel<HTMLElement>('[data-q]');
  const aText = qSel<HTMLElement>('[data-a]');
  const sr = qSel<HTMLElement>('[data-sr]');
  const svg = qSel<SVGSVGElement>('.pd-cord');
  const cord = svg?.querySelector('line') ?? null;
  const knotDot = svg?.querySelector('circle') ?? null;
  const shadow = qSel<HTMLElement>('.pd-shadow');
  const wipe = qSel<HTMLElement>('.pd-wipe');
  const grab = qSel<HTMLElement>('.pd-grab');
  const hit = qSel<HTMLAnchorElement>('.pd-hit');
  const canvas = qSel<HTMLCanvasElement>('canvas.pd-gl');

  if (!lineQ || !lineA || !qText || !aText || !svg || !cord || !knotDot || !shadow || !wipe || !grab || !hit || !canvas) {
    return { update() {}, destroy() {} };
  }

  let questions: NormalizedQuestion[] = [];
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    el.classList.add('pd-still');
    return { update() {}, destroy() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);

  // Studio environment for sharp beveled reflections + page bounce
  const env = new THREE.Scene();
  const roomGeo = new THREE.SphereGeometry(50, 32, 16);
  const roomMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const room = new THREE.Mesh(roomGeo, roomMat);
  env.add(room);

  const boxGeos: THREE.PlaneGeometry[] = [];
  const boxMats: THREE.MeshBasicMaterial[] = [];
  const addSoftbox = (w: number, h: number, p: [number, number, number], k: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffffff).multiplyScalar(k),
      side: THREE.DoubleSide,
    });
    boxGeos.push(g);
    boxMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
    return mesh;
  };
  addSoftbox(30, 10, [-10, 22, 16], 5);
  addSoftbox(6, 30, [24, 0, 10], 2.2);
  const bounce = addSoftbox(40, 14, [0, -20, 10], 1.1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT: THREE.WebGLRenderTarget | null = null;

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
  keyLight.position.set(-1, 2, 3);
  scene.add(keyLight);

  // Rounded extruded glossy medallion + torus cord loop
  const shape = new THREE.Shape();
  const halfSize = 0.5;
  const corner = 0.24;
  shape.moveTo(-halfSize + corner, -halfSize);
  shape.lineTo(halfSize - corner, -halfSize);
  shape.quadraticCurveTo(halfSize, -halfSize, halfSize, -halfSize + corner);
  shape.lineTo(halfSize, halfSize - corner);
  shape.quadraticCurveTo(halfSize, halfSize, halfSize - corner, halfSize);
  shape.lineTo(-halfSize + corner, halfSize);
  shape.quadraticCurveTo(-halfSize, halfSize, -halfSize, halfSize - corner);
  shape.lineTo(-halfSize, -halfSize + corner);
  shape.quadraticCurveTo(-halfSize, -halfSize, -halfSize + corner, -halfSize);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 8,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.08);

  const body = new THREE.MeshPhysicalMaterial({
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });

  const fc = document.createElement('canvas');
  fc.width = 512;
  fc.height = 512;
  const faceTex = new THREE.CanvasTexture(fc);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 8;

  const faceGeo = new THREE.PlaneGeometry(0.86, 0.86);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    transparent: true,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    emissive: 0xffffff,
    emissiveMap: faceTex,
    emissiveIntensity: 0.25,
  });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = 0.155;

  const loopGeo = new THREE.TorusGeometry(0.07, 0.022, 12, 32);
  const loopMat = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.6 });
  const loop = new THREE.Mesh(loopGeo, loopMat);
  loop.position.set(0, 0.6, 0);

  const tile = new THREE.Group();
  tile.add(new THREE.Mesh(geo, body), face, loop);
  scene.add(tile);
  const loopTop = new THREE.Vector3(0, 0.67, 0);

  const shade = (hex: string, k: number) => {
    const c = new THREE.Color(hex);
    c.offsetHSL(0, 0, k);
    return `#${c.getHexString()}`;
  };
  const lum = (hex: string) => {
    const c = new THREE.Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };

  let logoImg: HTMLImageElement | null = null;
  let logoSrc = '';
  const getFont = () => getComputedStyle(el).getPropertyValue('--pd-font').trim() || 'sans-serif';

  function drawFace() {
    const ctx = fc.getContext('2d');
    if (!ctx) return;
    const { bg, paper } = cfg.colors;
    const letters = (cfg.letters || '').trim().slice(0, 3);
    ctx.clearRect(0, 0, 512, 512);
    if (logoImg) {
      const k = Math.min(360 / logoImg.width, 360 / logoImg.height);
      ctx.drawImage(
        logoImg,
        256 - (logoImg.width * k) / 2,
        256 - (logoImg.height * k) / 2,
        logoImg.width * k,
        logoImg.height * k
      );
    } else if (letters) {
      ctx.fillStyle = bg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${letters.length > 2 ? 170 : letters.length > 1 ? 220 : 290}px ${getFont()}`;
      ctx.fillText(letters, 256, 270);
    } else {
      ctx.strokeStyle = bg;
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 150, 78, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = paper;
      ctx.beginPath();
      ctx.arc(256, 256, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(370, 168, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    faceTex.needsUpdate = true;
  }

  function loadLogo() {
    if (cfg.logo === logoSrc) return;
    logoSrc = cfg.logo;
    if (!cfg.logo) {
      logoImg = null;
      drawFace();
      return;
    }
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      if (logoSrc === cfg.logo && alive) {
        logoImg = im;
        drawFace();
      }
    };
    im.onerror = () => {
      if (alive) {
        logoImg = null;
        drawFace();
      }
    };
    im.src = cfg.logo;
  }

  let q = 0;
  function apply() {
    const { bg, bg2, ink, paper, tile: tileCol } = cfg.colors;
    const s = el.style;
    s.setProperty('--pd-bg', bg);
    s.setProperty('--pd-bg2', bg2);
    s.setProperty('--pd-ink', ink);
    s.setProperty('--pd-paper', paper);
    s.setProperty('--pd-tile', tileCol);
    s.setProperty('--pd-cord', shade(tileCol, -0.2));
    s.setProperty('--pd-qink', Math.abs(lum(paper) - lum(bg2)) > Math.abs(lum(bg) - lum(bg2)) ? paper : bg);
    el.classList.toggle('pd-wipe-on', !!cfg.wipe);
    el.classList.toggle('pd-upper', cfg.uppercase !== false);

    questions = normalizeQuestions(cfg.questions);
    if (!questions.length) questions = [{ text: 'Need gold alpha?', link: '#symphony-studio' }];
    q %= questions.length;
    qText!.textContent = questions[q].text;
    aText!.textContent = cfg.answer;
    if (sr) sr.textContent = `${questions.map((x) => x.text).join(' ')} ${cfg.answer}`;

    body.color.set(tileCol);
    loopMat.color.set(shade(tileCol, -0.2));
    roomMat.color.set(bg).multiplyScalar(0.35);
    (bounce.material as THREE.MeshBasicMaterial).color.set(bg).multiplyScalar(1.1);
    const nextEnv = pmrem.fromScene(env, 0.03);
    scene.environment = nextEnv.texture;
    envRT?.dispose();
    envRT = nextEnv;

    drawFace();
    loadLogo();
    widest = null;
  }

  interface Box {
    l: number;
    r: number;
    t: number;
    b: number;
  }
  let W = 0;
  let H = 0;
  let phone = false;
  let pivot = { x: 0, y: 0 };
  let L = 0;
  let amp = 0;
  let tileSize = 80;
  let widest: Box | null = null;
  let shrink = 1;
  let alive = true;

  const measureRange = (n: Node) => {
    const rg = document.createRange();
    rg.selectNodeContents(n);
    return rg.getBoundingClientRect();
  };
  const tileSizeFor = () =>
    Math.min(phone ? Math.min(W * 0.18, 76) : Math.min(Math.max(W * 0.075, 84), 136), H * 0.15) * cfg.tileScale;
  const pivotY = () => -H * (phone ? 2 : 1.1);

  function measureAll(): Box {
    const hr = el.getBoundingClientRect();
    const keep = qText!.textContent;
    let l = 1e9;
    let rr = -1e9;
    let t = 1e9;
    let b = -1e9;
    const take = (rect: DOMRect) => {
      l = Math.min(l, rect.left - hr.left);
      rr = Math.max(rr, rect.right - hr.left);
      t = Math.min(t, rect.top - hr.top);
      b = Math.max(b, rect.bottom - hr.top);
    };
    for (const item of questions) {
      qText!.textContent = item.text;
      take(measureRange(qText!));
    }
    qText!.textContent = keep;
    take(measureRange(aText!));
    const measured: Box = { l, r: rr, t, b };
    widest = measured;
    return measured;
  }

  function textBox(): Box {
    if (widest) return widest;
    shrink = 1;
    el.style.setProperty('--pd-shrink', '1');
    let box: Box = { l: 0, r: W, t: H * 0.3, b: H * 0.6 };
    for (let i = 0; i < 6; i++) {
      box = measureAll();
      const ts = tileSizeFor();
      const py = pivotY();
      const Lt = box.b + ts * 1.05 - py;
      const need = Math.atan((Math.max(W / 2 - box.l, box.r - W / 2) + (phone ? 12 : 26)) / Math.max(1, box.t - py));
      const can = Math.asin(Math.min(0.98, Math.max(0.05, (W / 2 - ts * (phone ? 0.5 : 0.75)) / Math.max(1, Lt))));
      const foot = qSel<HTMLElement>('.pd-foot');
      const floor = foot ? foot.getBoundingClientRect().top - el.getBoundingClientRect().top - 10 : H - 10;
      const low = box.b + ts * 1.75;
      if (need <= can && low <= floor) break;
      const kw = need > can ? Math.tan(can) / Math.max(0.001, Math.tan(need)) : 1;
      const kh = low > floor ? Math.max(0.5, (floor - ts * 1.75 - box.t) / Math.max(1, box.b - box.t)) : 1;
      shrink = Math.max(0.5, shrink * Math.max(0.6, Math.min(kw, kh)) * 0.99);
      el.style.setProperty('--pd-shrink', String(shrink));
      if (shrink <= 0.5) {
        box = measureAll();
        break;
      }
    }
    return box;
  }

  function layout() {
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw < 10 || ch < 10) return;
    W = cw;
    H = ch;
    phone = W < 700;
    widest = null;
    renderer.setSize(W, H, false);
    camera.left = 0;
    camera.right = W;
    camera.top = 0;
    camera.bottom = -H;
    camera.updateProjectionMatrix();
    svg!.setAttribute('viewBox', `0 0 ${W} ${H}`);
    fit(true);
  }

  function fit(snap: boolean) {
    if (W < 10 || H < 10) return;
    tileSize = tileSizeFor();
    const tb = textBox();
    pivot = { x: W / 2, y: pivotY() };
    const Lt = tb.b + tileSize * 1.05 - pivot.y;
    let a = Math.atan((Math.max(W / 2 - tb.l, tb.r - W / 2) + (phone ? 12 : 26)) / Math.max(1, tb.t - pivot.y));
    a = Math.min(a, Math.asin(Math.min(0.98, Math.max(0.05, (W / 2 - tileSize * (phone ? 0.5 : 0.75)) / Math.max(1, Lt)))));
    L = snap || !L ? Lt : L + (Lt - L) * 0.15;
    amp = snap || !amp ? a : amp + (a - amp) * 0.15;
  }

  const ro = new ResizeObserver(() => {
    layout();
    if (W >= 10 && H >= 10 && visible && !raf && alive) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
  ro.observe(el);

  const refit = () => {
    widest = null;
    drawFace();
    if (W >= 10 && H >= 10) fit(true);
  };
  document.fonts?.addEventListener?.('loadingdone', refit);

  let phase = 0;
  let kick = 0;
  let kickV = 0;
  let theta = 0;
  let omega = 0;
  let lastSide = 1;
  let dragging: { theta: number } | null = null;
  let hist: { t: number; a: number }[] = [];

  function step(dt: number) {
    phase += (Math.PI * 2 * dt) / (3.4 / cfg.speed);
    const steady = REDUCED ? 0 : amp * Math.sin(phase);
    if (dragging) {
      kick = dragging.theta - steady;
      kickV = 0;
    } else {
      kickV += (-kick * 7 - kickV * 1.1) * dt;
      kick += kickV * dt;
    }
    const prev = theta;
    theta = Math.max(-1.2, Math.min(1.2, steady + kick));
    omega = (theta - prev) / Math.max(1e-4, dt);
  }

  function half(dx: number, dy: number, keepRight: boolean) {
    const pts: [number, number][] = [
      [0, 0],
      [W, 0],
      [W, H],
      [0, H],
    ];
    const out: [number, number][] = [];
    const px = pivot.x;
    const py = pivot.y;
    const side = (x: number, y: number) => (dx * (y - py) - dy * (x - px)) * (keepRight ? -1 : 1);
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      const sa = side(a[0], a[1]);
      const sb = side(b[0], b[1]);
      if (sa >= 0) out.push(a);
      if ((sa >= 0) !== (sb >= 0)) {
        const t = sa / (sa - sb);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out.length
      ? `polygon(${out.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
      : 'polygon(0 0,0 0,0 0)';
  }

  const localPos = (e: PointerEvent) => {
    const b = el.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const onDown = (e: PointerEvent) => {
    dragging = { theta };
    hist = [];
    grab.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const p = localPos(e);
    dragging.theta = Math.atan2(p.x - pivot.x, p.y - pivot.y);
    hist.push({ t: performance.now(), a: dragging.theta });
    if (hist.length > 6) hist.shift();
  };
  const onRelease = () => {
    if (!dragging) return;
    const v =
      hist.length > 1
        ? (hist[hist.length - 1].a - hist[0].a) / Math.max(0.016, (hist[hist.length - 1].t - hist[0].t) / 1000)
        : 0;
    dragging = null;
    kickV = Math.max(-6, Math.min(6, v));
  };
  grab.addEventListener('pointerdown', onDown);
  grab.addEventListener('pointermove', onMove);
  grab.addEventListener('pointerup', onRelease);
  grab.addEventListener('pointercancel', onRelease);

  const onHitClick = (e: MouseEvent) => {
    const href = hit.getAttribute('href') || '#';
    if (cfg.onNavigate) {
      e.preventDefault();
      cfg.onNavigate(href, hit.getAttribute('aria-label') || cfg.answer);
    }
  };
  hit.addEventListener('click', onHitClick);

  let lastHref = '';
  const setLink = (showingQ: boolean) => {
    const href = (showingQ && questions[q]?.link) || cfg.answerLink || '#';
    if (href !== lastHref) {
      hit.setAttribute('href', href);
      lastHref = href;
    }
    hit.setAttribute('aria-label', showingQ ? questions[q].text : cfg.answer);
  };

  let visible = true;
  let raf = 0;
  let last = performance.now();
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !raf && alive) {
      if (W < 10 || H < 10) layout();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
  io.observe(el);

  function frame(now: number) {
    raf = 0;
    if (!visible || !alive) return;
    if (W < 10 || H < 10) {
      layout();
      if (W < 10 || H < 10) return;
    }
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    fit(false);
    step(dt);

    const tx = pivot.x + Math.sin(theta) * L;
    const ty = pivot.y + Math.cos(theta) * L;

    tile.position.set(tx, -ty, 0);
    tile.scale.setScalar(tileSize);
    tile.rotation.set(0.1 + omega * 0.03, -theta * 0.45 + omega * 0.08, theta);
    tile.updateMatrixWorld();

    const k = loopTop.clone().applyMatrix4(tile.matrixWorld);
    const kx = k.x;
    const ky = -k.y;
    cord!.setAttribute('x1', String(pivot.x));
    cord!.setAttribute('y1', String(pivot.y));
    cord!.setAttribute('x2', String(kx));
    cord!.setAttribute('y2', String(ky));
    knotDot!.setAttribute('cx', String(kx));
    knotDot!.setAttribute('cy', String(ky));

    const len = Math.hypot(kx - pivot.x, ky - pivot.y) || 1;
    const dx = (kx - pivot.x) / len;
    const dy = (ky - pivot.y) / len;
    const qClip = half(dx, dy, true);
    lineQ!.style.clipPath = qClip;
    lineA!.style.clipPath = half(dx, dy, false);
    wipe!.style.clipPath = cfg.wipe ? qClip : '';

    const side = Math.sign(omega);
    if (side < 0 && lastSide > 0 && theta > amp * 0.55 && !dragging && questions.length > 1) {
      q = (q + 1) % questions.length;
      qText!.textContent = questions[q].text;
    }
    if (side) lastSide = side;
    setLink(theta > 0);

    shadow!.style.width = `${tileSize * 1.1}px`;
    shadow!.style.height = `${tileSize * 1.1}px`;
    shadow!.style.transform = `translate(${tx - tileSize * 0.27}px, ${ty - tileSize * 0.13}px) rotate(${theta}rad)`;

    grab!.style.width = `${tileSize * 1.3}px`;
    grab!.style.height = `${tileSize * 1.3}px`;
    grab!.style.transform = `translate(${tx - tileSize * 0.65}px, ${ty - tileSize * 0.65}px)`;

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  apply();
  layout();
  el.classList.add('pd-on');
  document.fonts?.ready.then(() => {
    if (alive) {
      refit();
      layout();
    }
  });
  raf = requestAnimationFrame(frame);

  return {
    update(next: Partial<PendulumOptions> = {}) {
      const restart = next.questions !== undefined;
      cfg = {
        ...cfg,
        ...next,
        colors: { ...cfg.colors, ...(next.colors || {}) },
      };
      if (restart) q = 0;
      apply();
      layout();
    },
    destroy() {
      alive = false;
      el.classList.remove('pd-on');
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', refit);
      grab.removeEventListener('pointerdown', onDown);
      grab.removeEventListener('pointermove', onMove);
      grab.removeEventListener('pointerup', onRelease);
      grab.removeEventListener('pointercancel', onRelease);
      hit.removeEventListener('click', onHitClick);
      geo.dispose();
      faceGeo.dispose();
      loopGeo.dispose();
      roomGeo.dispose();
      boxGeos.forEach((g) => g.dispose());
      boxMats.forEach((m) => m.dispose());
      roomMat.dispose();
      body.dispose();
      faceMat.dispose();
      faceTex.dispose();
      loopMat.dispose();
      envRT?.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
