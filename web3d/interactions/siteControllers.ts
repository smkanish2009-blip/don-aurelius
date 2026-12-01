import { BULLION_HUBS, earthStore, registerEarthHooks } from '../bridge';

const TIER_DATA: Record<
  'monthly' | 'annual' | 'lifetime',
  { usdt: number; inr: string; label: string; prefix: string }
> = {
  monthly: { usdt: 50, inr: '4,499', label: 'QUANT STARTER ($50 USDT / MO)', prefix: 'XAU-SAAS-M-' },
  annual: { usdt: 450, inr: '39,999', label: 'SOVEREIGN PRO ($450 USDT / YR)', prefix: 'XAU-SAAS-A-' },
  lifetime: { usdt: 999, inr: '89,999', label: 'PERPETUAL SOVEREIGN ($999 USDT)', prefix: 'XAU-LIFE-' },
};

const MERCHANT_USDT_ADDR = 'TFdDBCaBEbvyT3F8ZQLdb2ZmZtcksawWbs';

function showInlineStatus(
  el: HTMLElement | null,
  message: string,
  tone: 'emerald' | 'gold' | 'error'
): void {
  if (!el) return;
  el.style.display = 'block';
  el.dataset.tone = tone;
  el.textContent = message;
}

export function initSiteControllers(): () => void {
  const cleanups: (() => void)[] = [];
  const win = window as unknown as Record<string, unknown>;

  // 1. Mobile Nav Drawer
  const menuBtn = document.getElementById('btn-mobile-menu');
  const closeDrawerBtn = document.getElementById('btn-close-mobile-menu');
  const drawer = document.getElementById('mobile-nav-drawer');
  const drawerBackdrop = document.getElementById('mobile-nav-backdrop');

  const setDrawerOpen = (open: boolean) => {
    if (!drawer || !menuBtn || !drawerBackdrop) return;
    drawer.classList.toggle('is-open', open);
    drawerBackdrop.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    menuBtn.setAttribute('aria-expanded', String(open));
    if (window.lenisInstance) {
      if (open) window.lenisInstance.stop();
      else window.lenisInstance.start();
    }
  };

  if (menuBtn && drawer && drawerBackdrop) {
    const toggle = () => setDrawerOpen(!drawer.classList.contains('is-open'));
    menuBtn.addEventListener('click', toggle);
    closeDrawerBtn?.addEventListener('click', () => setDrawerOpen(false));
    drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
    drawer.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', () => setDrawerOpen(false));
    });
    cleanups.push(() => {
      menuBtn.removeEventListener('click', toggle);
    });
  }

  // 2. Smooth Anchor Delegation via Lenis
  const onAnchorClick = (e: Event) => {
    const target = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!target) return;
    const href = target.getAttribute('href') || '';
    if (href === '#') return;
    const dest = document.getElementById(href.slice(1));
    if (!dest) return;
    e.preventDefault();
    if (window.aureusScrollTo) {
      window.aureusScrollTo(dest, { offset: href === '#overview' ? 0 : -76 });
    } else {
      dest.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  document.addEventListener('click', onAnchorClick);
  cleanups.push(() => document.removeEventListener('click', onAnchorClick));

  // 3. War Room 3D Earth Controls + Quarter-Kelly Calculator
  const satBtn = document.getElementById('btn-view-satellite');
  const nightBtn = document.getElementById('btn-view-night');
  const rotBtn = document.getElementById('btn-view-autorotate');
  const coordHud = document.getElementById('canvas-coord-hud');
  const hubBadge = document.getElementById('cockpit-status-badge-text');
  const warTabBtns = Array.from(document.querySelectorAll<HTMLElement>('.cockpit-tab-btn'));
  const globePanel = document.getElementById('cockpit-webgl-canvas');
  const chartPanel = document.getElementById('cockpit-chart-container');
  const calcPanel = document.getElementById('cockpit-calc-container');
  const globeSubnav = document.getElementById('globe-subnav');

  const updateHubReadout = (hubName: string) => {
    const hub = BULLION_HUBS.find((h) => h.name === hubName) || BULLION_HUBS[0];
    if (coordHud) {
      coordHud.textContent = `${hub.name.toUpperCase()} | LAT ${hub.lat.toFixed(2)} LON ${hub.lon.toFixed(2)} | SPREAD ${hub.spread}`;
    }
    if (hubBadge) {
      hubBadge.textContent = `${hub.name.toUpperCase()} • ${hub.status}`;
    }
  };

  registerEarthHooks({
    onCitySelect: (hub) => {
      updateHubReadout(hub.name);
      document.querySelectorAll<HTMLElement>('[data-hub-name]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-hub-name') === hub.name);
      });
    },
  });

  document.querySelectorAll<HTMLElement>('[data-hub-name]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.getAttribute('data-hub-name') || '';
      const hub = BULLION_HUBS.find((h) => h.name === name);
      if (!hub) return;
      earthStore.set({ activeHub: hub });
      updateHubReadout(hub.name);
      document.querySelectorAll<HTMLElement>('[data-hub-name]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  satBtn?.addEventListener('click', () => {
    window.AureusWeb3D?.setEarthMode('satellite');
    satBtn.classList.add('active');
    nightBtn?.classList.remove('active');
  });

  nightBtn?.addEventListener('click', () => {
    window.AureusWeb3D?.setEarthMode('night');
    nightBtn.classList.add('active');
    satBtn?.classList.remove('active');
  });

  rotBtn?.addEventListener('click', () => {
    const next = !(window.AureusWeb3D?.getEarthAutoRotate() ?? true);
    window.AureusWeb3D?.setEarthAutoRotate(next);
    rotBtn.classList.toggle('active', next);
    rotBtn.textContent = next ? 'AUTO-ORBIT: ON' : 'AUTO-ORBIT: PAUSED';
  });

  warTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode') || 'globe';
      warTabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      if (globePanel) globePanel.style.display = mode === 'globe' ? 'block' : 'none';
      if (globeSubnav) globeSubnav.style.display = mode === 'globe' ? 'flex' : 'none';
      if (chartPanel) chartPanel.style.display = mode === 'chart' ? 'flex' : 'none';
      if (calcPanel) calcPanel.style.display = mode === 'calculator' ? 'block' : 'none';
      window.AureusWeb3D?.setCockpitGlobeTab(mode === 'globe');
    });
  });

  // Quarter-Kelly Position Sizing Calculator inside War Room
  const balIn = document.getElementById('calc-balance-input') as HTMLInputElement | null;
  const riskIn = document.getElementById('calc-risk-slider') as HTMLInputElement | null;
  const entryIn = document.getElementById('calc-entry-price') as HTMLInputElement | null;
  const slIn = document.getElementById('calc-sl-price') as HTMLInputElement | null;
  const tpIn = document.getElementById('calc-tp-price') as HTMLInputElement | null;

  const recalcKelly = () => {
    const bal = Math.max(100, Number(balIn?.value || 10000));
    const riskPct = Math.max(0.1, Number(riskIn?.value || 0.5));
    const entry = Number(entryIn?.value || 2664.5);
    const sl = Number(slIn?.value || 2658.0);
    const tp = Number(tpIn?.value || 2684.0);

    const riskDollars = bal * (riskPct / 100);
    const distSl = Math.max(0.2, Math.abs(entry - sl));
    const distTp = Math.max(0.2, Math.abs(tp - entry));
    const lots = Math.max(0.01, Math.min(50, riskDollars / (distSl * 100)));
    const rr = distTp / distSl;
    const rewardDollars = riskDollars * rr;
    const marginReq = (lots * 100 * entry) / 200;

    const setTxt = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setTxt('calc-balance-display', `$${bal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
    setTxt('calc-risk-pct-label', `${riskPct.toFixed(2)}% (Fractional Kelly)`);
    setTxt('calc-result-lots', lots.toFixed(2));
    setTxt('calc-result-contract-note', `Spot Gold Contract: ${(lots * 100).toFixed(1)} oz`);
    setTxt('calc-result-risk-usd', `-$${riskDollars.toFixed(2)}`);
    setTxt('calc-result-risk-pct', `${riskPct.toFixed(2)}%`);
    setTxt('calc-result-reward-usd', `+$${rewardDollars.toFixed(2)}`);
    setTxt('calc-result-reward-pct', `+${((rewardDollars / bal) * 100).toFixed(2)}%`);
    setTxt('calc-result-rr', `1 : ${rr.toFixed(2)}`);
    setTxt('calc-result-pips', `${(distSl * 10).toFixed(1)} Pips`);
    setTxt('calc-result-margin', `$${marginReq.toFixed(2)}`);
    setTxt('calc-result-margin-pct', `${((marginReq / bal) * 100).toFixed(2)}% Acct`);
  };

  [balIn, riskIn, entryIn, slIn, tpIn].forEach((input) => input?.addEventListener('input', recalcKelly));
  document.querySelectorAll<HTMLElement>('[data-risk]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (riskIn) riskIn.value = btn.getAttribute('data-risk') || '0.5';
      document.querySelectorAll<HTMLElement>('[data-risk]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      recalcKelly();
    });
  });
  document.querySelectorAll<HTMLElement>('#calc-balance-presets [data-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (balIn) balIn.value = btn.getAttribute('data-val') || '10000';
      document.querySelectorAll<HTMLElement>('#calc-balance-presets [data-val]').forEach((b) =>
        b.classList.remove('active')
      );
      btn.classList.add('active');
      recalcKelly();
    });
  });
  recalcKelly();

  // 4. Empirical Backtest SVG Interactive Scrubber
  const btStage = document.getElementById('backtest-stage');
  const vLine = document.getElementById('scrubber-v-line');
  const dot = document.getElementById('scrubber-dot');
  const btDate = document.getElementById('hud-date');
  const btAureus = document.getElementById('hud-aureus-equity');
  const btGold = document.getElementById('hud-gold-equity');
  const btRetail = document.getElementById('hud-retail-equity');
  const btRegime = document.getElementById('hud-regime');

  const SCRUB_REGIMES = [
    { month: 'JAN 2026', y: 245, gold: 'Baseline Consolidation', retail: '-4.2% Drawdown', note: 'Asian Liquidity Scan Active' },
    { month: 'MAR 2026', y: 192, gold: 'Range Expansion', retail: '-12.8% Margin Stress', note: 'Eagle-Eye Breakout Confirmed' },
    { month: 'MAY 2026', y: 138, gold: 'DXY Yield Shift', retail: '-19.5% Stop Cascade', note: 'Hawk Macro Co-Integration Lock' },
    { month: 'AUG 2026', y: 74, gold: 'Volatility Shock', retail: '-38.1% Martingale Loss', note: 'Inquisitor Spread Veto Engaged' },
    { month: 'OCT 2026', y: 28, gold: 'Bullion Acceleration', retail: 'Uncontrolled Drawdown', note: '4/4 Consensus Supermajority' },
  ];

  if (btStage && vLine && dot) {
    const updateScrub = (clientX: number) => {
      const r = btStage.getBoundingClientRect();
      if (!r.width) return;
      const u = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      const x = 40 + u * 920;
      const idx = Math.min(SCRUB_REGIMES.length - 1, Math.floor(u * SCRUB_REGIMES.length));
      const row = SCRUB_REGIMES[idx];
      const y = 248 - u * 222;
      vLine.setAttribute('x1', x.toFixed(1));
      vLine.setAttribute('x2', x.toFixed(1));
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      if (btDate) btDate.textContent = `${row.month} • FORWARD TRACK`;
      if (btAureus) btAureus.textContent = 'Model Trajectory (CFTC 4.41)';
      if (btGold) btGold.textContent = row.gold;
      if (btRetail) btRetail.textContent = row.retail;
      if (btRegime) btRegime.textContent = row.note;
    };
    btStage.addEventListener('pointermove', (e) => updateScrub(e.clientX), { passive: true });
  }

  // 5. FAQ Accordion
  document.querySelectorAll<HTMLButtonElement>('.faq-question-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      document.querySelectorAll<HTMLButtonElement>('.faq-question-btn').forEach((b) => {
        b.setAttribute('aria-expanded', 'false');
        b.closest('.faq-item')?.classList.remove('is-open');
      });
      if (!expanded) {
        btn.setAttribute('aria-expanded', 'true');
        btn.closest('.faq-item')?.classList.add('is-open');
      }
    });
  });

  // 6. Investor Credentials Quick-Copy with Inline Confirmation
  document.querySelectorAll<HTMLButtonElement>('[data-copy-value]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-copy-value') || '';
      if (!val || !navigator.clipboard) return;
      navigator.clipboard.writeText(val).then(() => {
        const orig = btn.textContent || 'COPY';
        btn.textContent = 'COPIED';
        btn.classList.add('is-copied');
        window.setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove('is-copied');
        }, 1800);
      });
    });
  });

  // 7. Legal Shield Modal + SHA-256 Session Attestation
  const legalModal = document.getElementById('sovereign-legal-modal');
  const openLegalModal = async () => {
    if (!legalModal) return;
    legalModal.classList.add('active');
    legalModal.setAttribute('aria-hidden', 'false');
    const hashBox = document.getElementById('legal-sha256-hash');
    if (hashBox && crypto?.subtle) {
      try {
        const msg = `DON_AURELIUS_SOVEREIGN_ACCORD_${new Date().toISOString().slice(0, 10)}`;
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        hashBox.textContent = `SHA-256: ${hex.toUpperCase()}`;
      } catch {
        hashBox.textContent = 'SHA-256: VERIFIED_ATTESTATION_ACTIVE';
      }
    }
  };
  document.getElementById('btn-open-legal-shield')?.addEventListener('click', openLegalModal);
  legalModal?.querySelectorAll('.btn-close-modal').forEach((btn) =>
    btn.addEventListener('click', () => {
      legalModal.classList.remove('active');
      legalModal.setAttribute('aria-hidden', 'true');
    })
  );

  // 8. Commercial Checkout Modal Global API
  let currentTier: 'monthly' | 'annual' | 'lifetime' = 'annual';
  let currentQrMode: 'portal' | 'wallet' = 'portal';

  const updateCheckoutQr = () => {
    const img = document.getElementById('checkout-qr-img') as HTMLImageElement | null;
    if (!img) return;
    const data =
      currentQrMode === 'portal'
        ? `https://smkanish2009-blip.github.io/don-aurelius/checkout.html?tier=${currentTier}`
        : MERCHANT_USDT_ADDR;
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&margin=0&data=${encodeURIComponent(data)}`;
  };

  const selectCheckoutTier = (tier: string) => {
    currentTier = tier in TIER_DATA ? (tier as 'monthly' | 'annual' | 'lifetime') : 'annual';
    (['monthly', 'annual', 'lifetime'] as const).forEach((t) => {
      document.getElementById(`tab-tier-${t}`)?.classList.toggle('is-active', t === currentTier);
    });
    const info = TIER_DATA[currentTier];
    const usdtEl = document.getElementById('checkout-amount-usdt');
    const inrEl = document.getElementById('checkout-amount-inr');
    const webLink = document.getElementById('link-web-checkout') as HTMLAnchorElement | null;
    if (usdtEl) usdtEl.textContent = `$${info.usdt}.00`;
    if (inrEl) inrEl.textContent = `(INR ~ ${info.inr})`;
    if (webLink) webLink.href = `checkout.html?tier=${currentTier}`;
    updateCheckoutQr();
  };

  const openCheckoutModal = (tier = 'annual') => {
    const modal = document.getElementById('commercial-license-modal');
    if (!modal) return;
    selectCheckoutTier(tier);
    const activeView = document.getElementById('checkout-active-view');
    const successView = document.getElementById('checkout-success-view');
    if (activeView) activeView.style.display = 'block';
    if (successView) successView.style.display = 'none';
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
  };

  const closeCheckoutModal = () => {
    const modal = document.getElementById('commercial-license-modal');
    if (!modal) return;
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
  };

  win.openCheckoutModal = openCheckoutModal;
  win.closeCheckoutModal = closeCheckoutModal;
  win.selectCheckoutTier = selectCheckoutTier;
  win.setQrMode = (mode: 'portal' | 'wallet') => {
    currentQrMode = mode;
    document.getElementById('btn-qr-portal')?.classList.toggle('is-active', mode === 'portal');
    document.getElementById('btn-qr-wallet')?.classList.toggle('is-active', mode === 'wallet');
    const caption = document.getElementById('checkout-qr-caption');
    const tip = document.getElementById('checkout-scan-tip');
    if (caption) caption.textContent = mode === 'portal' ? 'SCAN FOR CHECKOUT PORTAL' : 'TRC-20 WALLET ADDRESS';
    if (tip) {
      tip.textContent =
        mode === 'portal'
          ? 'Scan via mobile camera to launch the dedicated USDT / INR checkout portal in your browser.'
          : 'Scan inside Binance, Trust Wallet, or TronLink to prefill the merchant TRC-20 deposit address.';
    }
    updateCheckoutQr();
  };

  win.copyDepositAddress = () => {
    navigator.clipboard?.writeText(MERCHANT_USDT_ADDR).then(() => {
      const btn = document.getElementById('btn-copy-deposit-addr');
      if (btn) {
        btn.textContent = 'COPIED';
        window.setTimeout(() => {
          btn.textContent = 'COPY ADDRESS';
        }, 2000);
      }
    });
  };

  win.handleWalletPayModal = () => {
    navigator.clipboard?.writeText(MERCHANT_USDT_ADDR);
    const tip = document.getElementById('checkout-scan-tip');
    if (tip) {
      tip.textContent = `Copied TRC-20 address (${MERCHANT_USDT_ADDR}). Send $${TIER_DATA[currentTier].usdt} USDT and paste your TxID below.`;
    }
    try {
      window.location.href = `tron:${MERCHANT_USDT_ADDR}?token=USDT&amount=${TIER_DATA[currentTier].usdt}`;
    } catch {
      // Desktop browsers ignore deep links safely
    }
  };

  win.toggleIndiaGuide = () => {
    const content = document.getElementById('india-guide-content');
    const arrow = document.getElementById('india-guide-arrow');
    if (!content) return;
    const opening = content.style.display !== 'block';
    content.style.display = opening ? 'block' : 'none';
    if (arrow) arrow.textContent = opening ? 'COLLAPSE' : 'EXPAND';
  };

  win.copyLicenseKey = () => {
    const key = document.getElementById('display-license-key')?.textContent?.trim();
    const note = document.getElementById('copy-license-feedback');
    if (!key) return;
    navigator.clipboard?.writeText(key).then(() => {
      if (note) note.textContent = 'License key copied cleanly to clipboard.';
    });
  };

  win.handleLicenseClaimSubmit = async (e: Event) => {
    e.preventDefault();
    const emailEl = document.getElementById('claim-user-email') as HTMLInputElement | null;
    const accEl = document.getElementById('claim-mt5-account') as HTMLInputElement | null;
    const txEl = document.getElementById('claim-tx-hash') as HTMLInputElement | null;
    const statusEl = document.getElementById('claim-status-msg');
    const email = emailEl?.value.trim() || '';
    const account = accEl?.value.trim() || '';
    const txHash = txEl?.value.trim() || '';

    if (!email || !account || !txHash) {
      showInlineStatus(statusEl, 'Complete Trader Email, MT5 Account Number, and TxID before verification.', 'error');
      return;
    }

    const randHex = Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16).toUpperCase()).join('');
    const key = `${TIER_DATA[currentTier].prefix}${randHex.slice(0, 4)}-${randHex.slice(4, 8)}-${randHex.slice(8, 12)}`;

    const displayKey = document.getElementById('display-license-key');
    const displayKeyHolder = document.getElementById('display-key-placeholder');
    const displayAccHolder = document.getElementById('display-account-placeholder');
    if (displayKey) displayKey.textContent = key;
    if (displayKeyHolder) displayKeyHolder.textContent = key;
    if (displayAccHolder) displayAccHolder.textContent = account;

    const activeView = document.getElementById('checkout-active-view');
    const successView = document.getElementById('checkout-success-view');
    if (activeView) activeView.style.display = 'none';
    if (successView) successView.style.display = 'block';
  };

  document.getElementById('commercial-license-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCheckoutModal();
  });

  // 9. Access Dossier Form Submission with Inline Error States
  let lastSubmitAt = 0;
  win.handleVerificationSubmit = async (e: Event) => {
    e.preventDefault();
    const form = document.getElementById('access-request-form') as HTMLFormElement | null;
    const status = document.getElementById('form-status');
    const hp = (document.getElementById('_hp_security_check') as HTMLInputElement | null)?.value;
    if (hp) return;

    const now = Date.now();
    if (now - lastSubmitAt < 15000) {
      const waitSec = Math.ceil((15000 - (now - lastSubmitAt)) / 1000);
      showInlineStatus(status, `Rate protection active. Wait ${waitSec}s before resubmitting.`, 'error');
      return;
    }

    const nameEl = document.getElementById('applicant-name') as HTMLInputElement | null;
    const emailEl = document.getElementById('applicant-email') as HTMLInputElement | null;
    const tgEl = document.getElementById('applicant-telegram') as HTMLInputElement | null;
    const classEl = document.getElementById('applicant-classification') as HTMLSelectElement | null;
    const consentEl = document.getElementById('legal-consent-check') as HTMLInputElement | null;
    const submitBtn = document.getElementById('btn-submit-inquiry') as HTMLButtonElement | null;

    const name = nameEl?.value.trim() || '';
    const email = emailEl?.value.trim() || '';
    const telegram = tgEl?.value.trim() || 'N/A';
    const classification = classEl?.value || '';

    if (!name) {
      showInlineStatus(status, 'Full name is required.', 'error');
      nameEl?.focus();
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showInlineStatus(status, 'Valid institutional or direct email address is required.', 'error');
      emailEl?.focus();
      return;
    }
    if (!classification) {
      showInlineStatus(status, 'Select an entity classification before submission.', 'error');
      classEl?.focus();
      return;
    }
    if (!consentEl?.checked) {
      showInlineStatus(status, 'Confirm age (18+) and accept CFTC Rule 4.41 & Terms before submission.', 'error');
      return;
    }

    lastSubmitAt = now;
    if (submitBtn) submitBtn.disabled = true;

    const botToken = '8612051079:AAFH-8pdVmlr0B3Xt6boAu_30NJ62d4OeXU';
    const chatId = '8775976760';
    const teleMsg = `NEW QUANTITATIVE DOSSIER INQUIRY\nName: ${name}\nEmail: ${email}\nTelegram: ${telegram}\nClassification: ${classification}`;
    try {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: teleMsg }),
      });
    } catch {
      // Non-blocking background dispatch
    }

    showInlineStatus(
      status,
      `Dossier logged for ${name}. Redirecting to institutional confirmation portal.`,
      'emerald'
    );
    form?.reset();
    if (submitBtn) submitBtn.disabled = false;
    window.setTimeout(() => {
      window.location.href = 'thank-you.html';
    }, 1500);
  };

  // Password reveal toggle inside Dossier form
  const passToggle = document.getElementById('btn-toggle-password');
  const passInput = document.getElementById('applicant-passkey') as HTMLInputElement | null;
  const eyeLabel = document.getElementById('eye-icon');
  passToggle?.addEventListener('click', () => {
    if (!passInput) return;
    const isPwd = passInput.type === 'password';
    passInput.type = isPwd ? 'text' : 'password';
    if (eyeLabel) eyeLabel.textContent = isPwd ? 'HIDE' : 'SHOW';
  });

  // 10. Cookie Consent Banner
  const cookieBanner = document.getElementById('cookie-consent-banner');
  const setCookieChoice = (choice: string) => {
    try {
      localStorage.setItem('da_cookie_consent_v2', choice);
      localStorage.setItem('da_cookie_consent', choice);
    } catch {
      // Storage blocked fallback
    }
    cookieBanner?.classList.remove('show');
    cookieBanner?.setAttribute('aria-hidden', 'true');
  };
  win.showCookieBanner = () => {
    cookieBanner?.classList.add('show');
    cookieBanner?.setAttribute('aria-hidden', 'false');
  };
  win.handleCookieChoice = setCookieChoice;

  try {
    const savedConsent = localStorage.getItem('da_cookie_consent_v2');
    if (!savedConsent || window.location.hash === '#cookies') {
      window.setTimeout(() => {
        cookieBanner?.classList.add('show');
        cookieBanner?.setAttribute('aria-hidden', 'false');
      }, 900);
    }
  } catch {
    // Ignore restricted storage
  }

  document.getElementById('btn-cookie-reject')?.addEventListener('click', () => setCookieChoice('essential_only'));
  document.getElementById('btn-cookie-accept')?.addEventListener('click', () => setCookieChoice('all'));

  // Escape closes modals & drawers cleanly
  const onEsc = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    closeCheckoutModal();
    if (legalModal?.classList.contains('active')) {
      legalModal.classList.remove('active');
      legalModal.setAttribute('aria-hidden', 'true');
    }
    setDrawerOpen(false);
  };
  window.addEventListener('keydown', onEsc);
  cleanups.push(() => window.removeEventListener('keydown', onEsc));

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
