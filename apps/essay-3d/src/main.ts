import './styles.css';
import {
  ESSAY_PARAGRAPHS,
  ESSAY_TITLE,
  getMikeReply,
  MIND_PROMPTS,
  STATION_ORDER,
  STATIONS,
  type StationId,
} from './story';
import { BackstageConsoleEngine, type ConsoleSnapshot } from './scene/engine';

interface MindMessage {
  who: 'mike' | 'you';
  text: string;
}

const canvas = document.getElementById('sceneCanvas') as HTMLCanvasElement;
const fallback = document.getElementById('webglFallback') as HTMLDivElement;
const inspectorDrawer = document.getElementById('inspectorDrawer') as HTMLElement;
const inspectorKicker = document.getElementById('inspectorKicker') as HTMLElement;
const inspectorTitle = document.getElementById('inspectorTitle') as HTMLElement;
const inspectorBody = document.getElementById('inspectorBody') as HTMLElement;
const stationDock = document.getElementById('stationDock') as HTMLElement;
const mikeLineText = document.getElementById('mikeLineText') as HTMLElement;
const statFps = document.getElementById('statFps') as HTMLElement;
const statVram = document.getElementById('statVram') as HTMLElement;
const introBanner = document.getElementById('introBanner') as HTMLElement;
const essayModal = document.getElementById('essayModal') as HTMLElement;
const essayBody = document.getElementById('essayBody') as HTMLElement;
const essayModalTitle = document.getElementById('essayModalTitle') as HTMLElement;

const mindLog: MindMessage[] = [
  {
    who: 'mike',
    text: 'Five case files open. Pick a prompt below or type an off-script question to test how fast I catch the loophole.',
  },
];
let fallbackCursor = 0;
let lastRenderedStation: StationId | null = null;
let lastSnapshot: ConsoleSnapshot | null = null;
let introTimer = 0;

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function populateEssay() {
  essayModalTitle.textContent = ESSAY_TITLE;
  essayBody.innerHTML = ESSAY_PARAGRAPHS.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
}

function buildStationDock() {
  stationDock.innerHTML = STATION_ORDER.map((id) => {
    const meta = STATIONS[id];
    return `<button class="dock-btn${id === 'overview' ? ' active' : ''}" data-station="${id}" type="button">${escapeHtml(meta.label)}</button>`;
  }).join('');

  stationDock.querySelectorAll<HTMLButtonElement>('[data-station]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.station as StationId;
      engine.selectStation(id);
    });
  });
}

function syncDockActive(id: StationId) {
  stationDock.querySelectorAll<HTMLButtonElement>('[data-station]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.station === id);
  });
}

function buildSparklineSvg(latencies: number[], patched: boolean): string {
  const pts = latencies.slice(-12);
  const w = 300;
  const h = 44;
  const step = pts.length > 1 ? w / (pts.length - 1) : w;
  const coords = pts
    .map((ms, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - 4 - Math.min(36, (ms / 230) * 36)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
  const stroke = patched ? '#34d399' : '#e5536b';
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" aria-label="Input latency sparkline">
    <line x1="0" y1="22" x2="${w}" y2="22" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3" />
    <polyline fill="none" stroke="${stroke}" stroke-width="1.8" points="${coords}" />
  </svg>`;
}

function renderInspector(s: ConsoleSnapshot) {
  if (s.activeStation === 'overview') {
    inspectorDrawer.classList.remove('open');
    lastRenderedStation = 'overview';
    return;
  }

  const meta = STATIONS[s.activeStation];
  inspectorKicker.textContent = meta.kicker;
  inspectorTitle.textContent = meta.title;
  inspectorDrawer.classList.add('open');

  if (s.activeStation === 'form') {
    const bustFpsPct = s.formCorpBust ? Math.round((14 / 60) * 100) : Math.round((s.fps / 60) * 100);
    const vramPct = s.formCorpBust ? 100 : 4;
    inspectorBody.innerHTML = `
      <p class="lead-copy">${escapeHtml(meta.subtitle)}</p>
      <div class="toggle-pair">
        <button class="btn${!s.formCorpBust ? ' active' : ''}" id="btnFormDie" type="button">Source Die</button>
        <button class="btn${s.formCorpBust ? ' danger' : ''}" id="btnFormBust" type="button">Corp Bust</button>
      </div>
      ${
        s.formCorpBust
          ? `<div class="tut-banner">
              <strong>SIMULATED BLOAT: 14 FPS (BUST ONLY)</strong>
              Only the hologram bust stutters at ~10 Hz. The console and camera stay smooth.
            </div>
            <button class="btn primary full" id="btnKillHologram" type="button">Kill Hologram</button>`
          : ''
      }
      <div class="metric-grid">
        <div class="metric-cell">
          <div class="metric-k">${s.formCorpBust ? 'Bust (Simulated)' : 'Frame Rate'}</div>
          <div class="metric-v ${s.formCorpBust ? 'bad' : 'ok'}">${s.formCorpBust ? '14 FPS' : `${s.fps} FPS`}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">${s.formCorpBust ? 'Bust VRAM' : 'Est. VRAM'}</div>
          <div class="metric-v ${s.formCorpBust ? 'bad' : 'amber'}">${s.formCorpBust ? '4,820 MB' : '0.14 MB'}</div>
        </div>
      </div>
      <div class="bar-row">
        <div class="bar-label"><span>${s.formCorpBust ? 'Simulated bust frame pacing' : 'Viewport smoothness'}</span><span>${s.formCorpBust ? '14 / 60' : `${s.fps} / 60`}</span></div>
        <div class="bar-track"><div class="bar-fill ${s.formCorpBust ? 'bad' : ''}" style="width:${bustFpsPct}%"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-label"><span>Model memory footprint</span><span>${s.formCorpBust ? '4,820 MB' : '0.14 MB'}</span></div>
        <div class="bar-track"><div class="bar-fill ${s.formCorpBust ? 'bad' : ''}" style="width:${vramPct}%"></div></div>
      </div>
      <p class="lead-copy">Tip: Click the brass switch beside the pedestal to toggle. Leaving 01 Form auto-resets to the Source Die.</p>
    `;
    document.getElementById('btnFormDie')?.addEventListener('click', () => engine.toggleCorpBust(false));
    document.getElementById('btnFormBust')?.addEventListener('click', () => engine.toggleCorpBust(true));
    document.getElementById('btnKillHologram')?.addEventListener('click', () => engine.toggleCorpBust(false));
  } else if (s.activeStation === 'mind') {
    const feedHtml = mindLog
      .map(
        (m) =>
          `<div class="mind-msg"><span class="mind-who ${m.who}">${m.who === 'mike' ? 'M.I.K.E.' : 'YOU'}</span>${escapeHtml(m.text)}</div>`,
      )
      .join('');
    const chipsHtml = MIND_PROMPTS.map(
      (q) => `<button class="btn prompt-chip" data-ask="${escapeHtml(q)}" type="button">${escapeHtml(q)}</button>`,
    ).join('');
    inspectorBody.innerHTML = `
      <p class="lead-copy">${escapeHtml(meta.subtitle)}</p>
      <div class="mind-log" id="mindLogFeed">${feedHtml}</div>
      <div class="prompt-stack">${chipsHtml}</div>
      <form class="ask-form" id="mindAskForm" autocomplete="off">
        <input class="ask-input" id="mindAskInput" type="text" placeholder="Ask off-script..." aria-label="Ask Mike Ross a question" />
        <button class="btn primary compact" type="submit">Ask</button>
      </form>
    `;
    const feed = document.getElementById('mindLogFeed');
    if (feed) feed.scrollTop = feed.scrollHeight;
    inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ask]').forEach((btn) => {
      btn.addEventListener('click', () => handleMindAsk(btn.dataset.ask || ''));
    });
    const form = document.getElementById('mindAskForm') as HTMLFormElement | null;
    const input = document.getElementById('mindAskInput') as HTMLInputElement | null;
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!input) return;
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      handleMindAsk(val);
    });
  } else if (s.activeStation === 'friction') {
    inspectorBody.innerHTML = `
      <p class="lead-copy">${escapeHtml(meta.subtitle)}</p>
      <div class="tut-banner${s.frictionPatched ? ' killed' : ''}">
        <strong>MANDATORY TUTORIAL · STEP 1 OF 14</strong>
        Please watch five minutes of pop-ups before pressing PLAY.
      </div>
      <button class="btn ${s.frictionPatched ? 'primary' : 'danger'} full" id="btnPressKeycap" type="button" ${s.frictionBusy ? 'disabled' : ''}>
        ${s.frictionBusy ? 'Waiting (200ms bloat)...' : 'Press PLAY Switch'}
      </button>
      <div class="toggle-pair">
        <button class="btn${!s.frictionPatched ? ' danger' : ''}" id="btnBloatMode" type="button">Before (200ms)</button>
        <button class="btn${s.frictionPatched ? ' active' : ''}" id="btnPatchMode" type="button">After (&lt;2ms)</button>
      </div>
      <div class="metric-grid">
        <div class="metric-cell">
          <div class="metric-k">Last Latency</div>
          <div class="metric-v ${s.frictionPatched ? 'ok' : 'bad'}">${s.frictionPatched ? `<${s.lastLatencyMs}ms` : `${s.lastLatencyMs}ms`}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">Presses</div>
          <div class="metric-v">${s.frictionClicks}</div>
        </div>
      </div>
      <div class="spark-wrap">${buildSparklineSvg(s.latencies, s.frictionPatched)}</div>
      <p class="lead-copy">Tip: Click the 3D keycap directly to depress it, or flip the brass lever beside it.</p>
    `;
    document.getElementById('btnPressKeycap')?.addEventListener('click', () => engine.pressKeycap());
    document.getElementById('btnBloatMode')?.addEventListener('click', () => engine.toggleFrictionOverride(false));
    document.getElementById('btnPatchMode')?.addEventListener('click', () => engine.toggleFrictionOverride(true));
  } else if (s.activeStation === 'crack') {
    inspectorBody.innerHTML = `
      <p class="lead-copy">${escapeHtml(meta.subtitle)}</p>
      <div class="toggle-pair">
        <button class="btn${s.crackSeamOpen ? ' active' : ''}" id="btnSeamOpen" type="button">0.04u Seam Open</button>
        <button class="btn${!s.crackSeamOpen ? ' active' : ''}" id="btnSeamClosed" type="button">Sterile Wall</button>
      </div>
      <div class="metric-grid">
        <div class="metric-cell">
          <div class="metric-k">Run Time</div>
          <div class="metric-v ${s.crackSeamOpen ? 'amber' : ''}">${s.crackLastTime}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">Route</div>
          <div class="metric-v ${s.crackSeamOpen ? 'ok' : ''}">${s.crackSeamOpen ? 'Corner Clip' : 'Detour'}</div>
        </div>
      </div>
      <button class="btn primary full" id="btnReplayCrack" type="button">Replay Run</button>
      <p class="lead-copy">Comparing routes: leaving the 0.04u gap open cuts the clear from 4.82s down to 1.28s.</p>
    `;
    document.getElementById('btnSeamOpen')?.addEventListener('click', () => engine.toggleCrackSeam(true));
    document.getElementById('btnSeamClosed')?.addEventListener('click', () => engine.toggleCrackSeam(false));
    document.getElementById('btnReplayCrack')?.addEventListener('click', () => engine.replayCrack(true));
  } else if (s.activeStation === 'world') {
    inspectorBody.innerHTML = `
      <p class="lead-copy">${escapeHtml(meta.subtitle)}</p>
      <button class="btn ${s.deckSplit ? 'active' : 'primary'} full" id="btnToggleDecks" type="button">
        ${s.deckSplit ? 'Lock Decks Flush' : 'Split Decks (Cutaway)'}
      </button>
      <div>
        <div class="deck-row human">
          <strong>UPPER DECK : HUMAN PLAY</strong>
          Warm studio surface, rough tabletop tokens, sweaty 1v1s, and midnight jokes no model can script.
        </div>
        <div class="deck-row">
          <strong>LOWER CHASSIS : AI CHORES</strong>
          Dark anodized racks and spinning brass gears handling servers, patch diffs, and boilerplate.
        </div>
      </div>
      <div class="proof-card">
        <div class="mono kicker">WORKING PROOF · LIVE PRODUCT</div>
        <div class="proof-title">Hexline (TFT Set 19 · Patch 19.2b)</div>
        <p class="lead-copy">94 CommunityDragon units, 32 unlocks, NetworkX knowledge graph, pgvector RRF, n8n monitor, and zero-setup Demo Mode.</p>
        <div class="toggle-pair">
          <a class="btn primary" id="hexlineLiveLink" href="https://hexline-iota.vercel.app/" target="_blank" rel="noopener noreferrer">Open Hexline</a>
          <a class="btn" href="https://github.com/lhcaps/TFT-CHATBOX" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
        </div>
      </div>
    `;
    document.getElementById('btnToggleDecks')?.addEventListener('click', () => engine.toggleDeckCutaway());
  }

  lastRenderedStation = s.activeStation;
}

function handleMindAsk(raw: string) {
  const clean = raw.trim();
  if (!clean) return;
  const reply = getMikeReply(clean, fallbackCursor);
  fallbackCursor += 1;
  mindLog.push({ who: 'you', text: clean }, { who: 'mike', text: reply });
  if (mindLog.length > 14) mindLog.splice(0, 2);
  mikeLineText.textContent = reply;
  if (lastSnapshot && lastSnapshot.activeStation === 'mind') {
    renderInspector(lastSnapshot);
  }
}

function updateStatsStrip(s: ConsoleSnapshot) {
  statFps.textContent = String(s.fps);
  statFps.classList.remove('bad');
  statVram.textContent = s.formCorpBust ? 'SIM 4,820MB' : '0.14MB';
  statVram.classList.toggle('bad', s.formCorpBust);
}

function showIntroBanner() {
  window.clearTimeout(introTimer);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    introBanner.hidden = true;
    return;
  }
  introBanner.hidden = false;
  introTimer = window.setTimeout(() => {
    introBanner.hidden = true;
  }, 4200);
}

populateEssay();
buildStationDock();

const engine = new BackstageConsoleEngine(canvas, {
  onStateChange: (snapshot) => {
    lastSnapshot = snapshot;
    if (!snapshot.webglOk) {
      fallback.hidden = false;
      return;
    }
    syncDockActive(snapshot.activeStation);
    updateStatsStrip(snapshot);
    // Avoid clobbering focused Mind input while user types unless station changed
    if (
      snapshot.activeStation === 'mind' &&
      lastRenderedStation === 'mind' &&
      document.activeElement?.id === 'mindAskInput'
    ) {
      return;
    }
    renderInspector(snapshot);
  },
  onMikeSay: (line) => {
    mikeLineText.textContent = line;
  },
  onHexlineCartridgeClick: () => {
    const link = document.getElementById('hexlineLiveLink');
    link?.focus();
    mikeLineText.textContent = 'Hexline cartridge ready. Use Open Hexline in Station 05 to launch the live app.';
  },
});

if (engine.isWebGLAvailable()) {
  showIntroBanner();
}

document.getElementById('resetViewBtn')?.addEventListener('click', () => engine.resetView());
document.getElementById('replayIntroBtn')?.addEventListener('click', () => {
  engine.resetView();
  showIntroBanner();
});
document.getElementById('skipIntroBtn')?.addEventListener('click', () => {
  window.clearTimeout(introTimer);
  introBanner.hidden = true;
});
document.getElementById('closeInspectorBtn')?.addEventListener('click', () => engine.selectStation('overview'));

const openEssay = () => {
  essayModal.hidden = false;
};
const closeEssay = () => {
  essayModal.hidden = true;
};

document.getElementById('essayBtn')?.addEventListener('click', openEssay);
document.getElementById('fallbackEssayBtn')?.addEventListener('click', openEssay);
document.getElementById('closeEssayBtn')?.addEventListener('click', closeEssay);
essayModal.addEventListener('click', (e) => {
  if (e.target === essayModal) closeEssay();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!essayModal.hidden) closeEssay();
    else engine.selectStation('overview');
  }
});

window.addEventListener('beforeunload', () => {
  engine.dispose();
});
