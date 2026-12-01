export function initBentoMicroCharts(): () => void {
  const container = document.getElementById('features');
  if (!container) return () => {};

  const canvases = Array.from(container.querySelectorAll<HTMLCanvasElement>('[data-micro-chart]'));
  if (!canvases.length) return () => {};

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false;
  let raf = 0;

  const resizeCanvas = (canvas: HTMLCanvasElement) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 110;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  };

  const drawSpotSafetyChart = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    // Subtle hairline grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let y = 18; y < h; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Hard drawdown safety guardrail floor
    const floorY = h * 0.74;
    ctx.strokeStyle = 'rgba(212,175,55,0.45)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sovereign unleveraged spot trajectory (#00FF94)
    const pts: [number, number][] = [];
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = u * w;
      const trend = h * 0.68 - u * h * 0.48;
      const wave = Math.sin(u * 10 - t * 1.35) * 6 + Math.cos(u * 19 + t * 0.8) * 3.2;
      const y = Math.min(floorY - 4, Math.max(12, trend + wave));
      pts.push([x, y]);
    }

    const grad = ctx.createLinearGradient(0, 10, 0, h);
    grad.addColorStop(0, 'rgba(0, 255, 148, 0.22)');
    grad.addColorStop(1, 'rgba(0, 255, 148, 0)');
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.strokeStyle = '#00FF94';
    ctx.lineWidth = 2;
    ctx.stroke();

    const last = pts[pts.length - 1];
    ctx.fillStyle = '#00FF94';
    ctx.beginPath();
    ctx.arc(last[0] - 4, last[1], 3.5, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawLiquidityRadarChart = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    const cols = 34;
    const colW = w / cols;
    for (let i = 0; i < cols; i++) {
      const u = i / cols;
      const val =
        0.25 +
        0.45 * (0.5 + 0.5 * Math.sin(u * 9.0 + t * 1.8)) * (0.55 + 0.45 * Math.cos(u * 15 - t));
      const barH = Math.max(6, val * (h - 16));
      const x = i * colW + 1.5;
      const y = h - barH;
      const isSweep = (i + Math.floor(t * 4)) % 11 === 0;
      ctx.fillStyle = isSweep ? '#00FF94' : 'rgba(212, 175, 55, 0.48)';
      ctx.fillRect(x, y, Math.max(2, colW - 3.5), barH);
    }

    // Scanning overlay sweep beam
    const sweepX = ((t * 0.28) % 1) * w;
    const beam = ctx.createLinearGradient(sweepX - 36, 0, sweepX + 2, 0);
    beam.addColorStop(0, 'rgba(212, 175, 55, 0)');
    beam.addColorStop(1, 'rgba(212, 175, 55, 0.25)');
    ctx.fillStyle = beam;
    ctx.fillRect(Math.max(0, sweepX - 36), 0, 38, h);
  };

  const drawMonteCarloChart = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    const pathCount = 9;
    for (let p = 0; p < pathCount; p++) {
      const bias = (p - (pathCount - 1) / 2) * 0.14;
      const isMedian = p === 4 || p === 5;
      ctx.beginPath();
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        const x = u * w;
        const spread = u * (h * 0.42) * bias + Math.sin(u * 8 + t * 1.1 + p) * (4 + u * 6);
        const y = h * 0.58 - u * h * 0.26 + spread;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isMedian ? '#00FF94' : 'rgba(212, 175, 55, 0.34)';
      ctx.lineWidth = isMedian ? 2 : 1;
      ctx.stroke();
    }
  };

  const drawRiskGuardrailsChart = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    const baseline = h * 0.52;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.22);
    ctx.lineTo(w, h * 0.22);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const x = u * w;
      const jitter =
        Math.sin(u * 22 - t * 3.1) * 9 + Math.cos(u * 35 + t * 2.2) * 5;
      const spike = Math.sin(u * 5 - t * 1.2) > 0.92 ? -14 : 0;
      const y = Math.max(h * 0.28, Math.min(h - 8, baseline + jitter + spike));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 1.75;
    ctx.stroke();
  };

  const drawConsensusChart = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.clearRect(0, 0, w, h);
    const colors = ['#D4AF37', '#F2D272', '#00FF94', 'rgba(255,255,255,0.55)'];
    for (let c = 0; c < 4; c++) {
      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const u = i / 36;
        const x = u * w;
        const converge = 1 - u * 0.72;
        const phase = t * 1.9 + c * 1.4;
        const y = h * 0.5 + Math.sin(u * 10 + phase) * 16 * converge;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = colors[c];
      ctx.lineWidth = c === 2 ? 2 : 1.2;
      ctx.stroke();
    }
  };

  const renderAll = (now: number) => {
    raf = 0;
    const t = reducedMotion ? 0.5 : now * 0.001;
    canvases.forEach((canvas) => {
      const kind = canvas.getAttribute('data-micro-chart');
      const { ctx, w, h } = resizeCanvas(canvas);
      if (!ctx) return;
      if (kind === 'spot-safety') drawSpotSafetyChart(ctx, w, h, t);
      else if (kind === 'liquidity-radar') drawLiquidityRadarChart(ctx, w, h, t);
      else if (kind === 'monte-carlo') drawMonteCarloChart(ctx, w, h, t);
      else if (kind === 'risk-guardrails') drawRiskGuardrailsChart(ctx, w, h, t);
      else if (kind === 'consensus') drawConsensusChart(ctx, w, h, t);
    });
    if (visible && !reducedMotion) {
      raf = requestAnimationFrame(renderAll);
    }
  };

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) {
        raf = requestAnimationFrame(renderAll);
      }
    },
    { threshold: 0.05 }
  );
  io.observe(container);
  renderAll(performance.now());

  return () => {
    io.disconnect();
    cancelAnimationFrame(raf);
  };
}
