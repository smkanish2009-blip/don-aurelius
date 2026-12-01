interface SpotPairSpec {
  symbol: 'BTC/USDT' | 'ETH/USDT' | 'XAU/USD';
  venue: string;
  basePrice: number;
  decimals: number;
  volatility: number;
  spread: string;
  volume24h: string;
  strategy: string;
}

const PAIR_SPECS: Record<SpotPairSpec['symbol'], SpotPairSpec> = {
  'BTC/USDT': {
    symbol: 'BTC/USDT',
    venue: 'SPOT AGGREGATOR // L2 ORDERBOOK',
    basePrice: 96420.5,
    decimals: 2,
    volatility: 28.4,
    spread: '0.01%',
    volume24h: '$4.18B',
    strategy: 'Zero-Leverage Momentum Breakout',
  },
  'ETH/USDT': {
    symbol: 'ETH/USDT',
    venue: 'SPOT AGGREGATOR // DEPTH STREAM',
    basePrice: 3648.75,
    decimals: 2,
    volatility: 3.1,
    spread: '0.02%',
    volume24h: '$1.92B',
    strategy: 'Predator Liquidity Sweep',
  },
  'XAU/USD': {
    symbol: 'XAU/USD',
    venue: 'METATRADER 5 // LD4 IPC BRIDGE',
    basePrice: 2664.85,
    decimals: 2,
    volatility: 1.45,
    spread: '0.12 pips',
    volume24h: '$42.8B',
    strategy: 'Sovereign Bullion Consensus',
  },
};

const LOG_TEMPLATES: {
  stage: string;
  tone: 'emerald' | 'gold' | 'muted';
  msg: (pair: SpotPairSpec, price: string, survive: string) => string;
}[] = [
  {
    stage: 'INGESTION',
    tone: 'muted',
    msg: (p, price) => `${p.symbol} tick synced @ ${price} | orderbook imbalance +1.84 sigma`,
  },
  {
    stage: 'EAGLE_EYE',
    tone: 'gold',
    msg: (p) => `Structure scan: ${p.strategy} | M15 bullish orderblock verified`,
  },
  {
    stage: 'QUANTUM_TWIN',
    tone: 'gold',
    msg: (_p, _price, survive) => `1,000 jump-diffusion paths computed | survival probability ${survive}%`,
  },
  {
    stage: 'INQUISITOR',
    tone: 'emerald',
    msg: (p) => `Spread audit PASS (${p.spread}) | zero toxic flow detected | veto cleared`,
  },
  {
    stage: 'COUNCIL_VOTE',
    tone: 'emerald',
    msg: () => `War Room consensus 4/4 UNANIMOUS [HAWK: BUY | RADAR: BUY | PREDATOR: BUY | INQUISITOR: PASS]`,
  },
  {
    stage: 'SPOT_ROUTE',
    tone: 'emerald',
    msg: (p, price) => `Spot limit routed on ${p.symbol} @ ${price} | Quarter-Kelly allocation (0.50% risk) | 0.38ms`,
  },
];

export function initLiveTerminal(): () => void {
  const root = document.getElementById('imperial-terminal-mount');
  if (!root) return () => {};

  let activePair: SpotPairSpec['symbol'] = 'BTC/USDT';
  let isStreaming = true;
  let visible = false;
  let timer: number | null = null;
  let tickCount = 0;

  const currentPrices: Record<SpotPairSpec['symbol'], number> = {
    'BTC/USDT': PAIR_SPECS['BTC/USDT'].basePrice,
    'ETH/USDT': PAIR_SPECS['ETH/USDT'].basePrice,
    'XAU/USD': PAIR_SPECS['XAU/USD'].basePrice,
  };

  const sparkHistory: Record<SpotPairSpec['symbol'], number[]> = {
    'BTC/USDT': [96360, 96385, 96372, 96398, 96412, 96405, 96428, 96420.5],
    'ETH/USDT': [3641.2, 3643.8, 3642.1, 3645.5, 3646.9, 3647.4, 3648.1, 3648.75],
    'XAU/USD': [2662.4, 2663.1, 2662.8, 2663.6, 2664.1, 2663.95, 2664.5, 2664.85],
  };

  const priceEl = root.querySelector<HTMLElement>('[data-term-price]');
  const deltaEl = root.querySelector<HTMLElement>('[data-term-delta]');
  const venueEl = root.querySelector<HTMLElement>('[data-term-venue]');
  const spreadEl = root.querySelector<HTMLElement>('[data-term-spread]');
  const volumeEl = root.querySelector<HTMLElement>('[data-term-volume]');
  const logContainer = root.querySelector<HTMLElement>('[data-term-logs]');
  const sparkPath = root.querySelector<SVGPathElement>('[data-term-sparkline]');
  const streamBtn = root.querySelector<HTMLButtonElement>('[data-term-toggle]');
  const scanBtn = root.querySelector<HTMLButtonElement>('[data-term-cycle]');
  const pairBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-term-pair]'));

  const nowStamp = () => {
    const d = new Date();
    return d.toISOString().substring(11, 23);
  };

  const formatPrice = (pair: SpotPairSpec, val: number) =>
    pair.symbol === 'XAU/USD'
      ? `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `$${val.toLocaleString('en-US', { minimumFractionDigits: pair.decimals, maximumFractionDigits: pair.decimals })}`;

  const updateSparkline = () => {
    if (!sparkPath) return;
    const arr = sparkHistory[activePair];
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const span = Math.max(0.001, max - min);
    const d = arr
      .map((val, i) => {
        const x = (i / (arr.length - 1)) * 220;
        const y = 38 - ((val - min) / span) * 30;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    sparkPath.setAttribute('d', d);
  };

  const appendLogLine = (templateIdx?: number) => {
    if (!logContainer) return;
    const spec = PAIR_SPECS[activePair];
    const tpl = LOG_TEMPLATES[(templateIdx ?? tickCount) % LOG_TEMPLATES.length];
    const priceStr = formatPrice(spec, currentPrices[activePair]);
    const surviveStr = (99.1 + ((tickCount * 17) % 8) * 0.1).toFixed(2);

    const row = document.createElement('div');
    row.className = `terminal-log-row is-${tpl.tone}`;
    row.innerHTML = `<span class="t-time">${nowStamp()}</span><span class="t-stage">[${tpl.stage}]</span><span class="t-msg">${tpl.msg(spec, priceStr, surviveStr)}</span>`;

    logContainer.appendChild(row);
    while (logContainer.children.length > 14) {
      logContainer.removeChild(logContainer.firstElementChild!);
    }
    logContainer.scrollTop = logContainer.scrollHeight;
  };

  const renderPairState = () => {
    const spec = PAIR_SPECS[activePair];
    const cur = currentPrices[activePair];
    const pct = (((cur - spec.basePrice) / spec.basePrice) * 100 + 1.42).toFixed(2);

    if (priceEl) priceEl.textContent = formatPrice(spec, cur);
    if (deltaEl) deltaEl.textContent = `+${pct}%`;
    if (venueEl) venueEl.textContent = spec.venue;
    if (spreadEl) spreadEl.textContent = spec.spread;
    if (volumeEl) volumeEl.textContent = spec.volume24h;
    updateSparkline();
  };

  const stepSimulation = () => {
    tickCount += 1;
    const spec = PAIR_SPECS[activePair];
    const drift = (Math.sin(tickCount * 0.72) * 0.45 + 0.18) * (spec.volatility * 0.12);
    currentPrices[activePair] = Math.max(spec.basePrice * 0.985, currentPrices[activePair] + drift);

    const arr = sparkHistory[activePair];
    arr.push(currentPrices[activePair]);
    if (arr.length > 22) arr.shift();

    renderPairState();
    appendLogLine();
  };

  const syncButtons = () => {
    pairBtns.forEach((btn) => {
      const isMatch = btn.getAttribute('data-term-pair') === activePair;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    if (streamBtn) {
      streamBtn.textContent = isStreaming ? 'PAUSE STREAM' : 'RESUME STREAM';
      streamBtn.setAttribute('aria-pressed', String(isStreaming));
    }
  };

  pairBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-term-pair') as SpotPairSpec['symbol'] | null;
      if (!next || !PAIR_SPECS[next]) return;
      activePair = next;
      syncButtons();
      renderPairState();
      appendLogLine(0);
    });
  });

  if (streamBtn) {
    streamBtn.addEventListener('click', () => {
      isStreaming = !isStreaming;
      syncButtons();
    });
  }

  if (scanBtn) {
    scanBtn.addEventListener('click', () => {
      stepSimulation();
      appendLogLine(4);
    });
  }

  // Seed initial 5 realistic execution lines on load
  if (logContainer) {
    logContainer.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      tickCount = i;
      appendLogLine(i);
    }
  }
  syncButtons();
  renderPairState();

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && timer === null) {
        timer = window.setInterval(() => {
          if (visible && isStreaming) stepSimulation();
        }, 1650);
      } else if (!visible && timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    },
    { threshold: 0.05 }
  );
  io.observe(root);

  return () => {
    io.disconnect();
    if (timer !== null) window.clearInterval(timer);
  };
}
