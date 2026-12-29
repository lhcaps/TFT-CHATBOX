import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context for procedural texture.');
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG so textures look identical every build with zero flicker. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BrushedMetalMaps {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createBrushedMetalMaps(): BrushedMetalMaps {
  const [bCanvas, bCtx] = makeCanvas(512, 256);
  const [rCanvas, rCtx] = makeCanvas(512, 256);
  const rand = mulberry32(1902);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 256);

  rCtx.fillStyle = '#6c6c6c';
  rCtx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 650; i++) {
    const y = Math.floor(rand() * 256);
    const len = 80 + rand() * 380;
    const x = rand() * (512 - len * 0.4);
    const v = 108 + Math.floor(rand() * 42);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    bCtx.fillRect(x, y, len, 1);

    const rv = 88 + Math.floor(rand() * 68);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fillRect(x, y, len, 1);
  }

  return {
    bumpMap: finalizeTexture(bCanvas, false, 2, 2),
    roughnessMap: finalizeTexture(rCanvas, false, 2, 2),
  };
}

export function createSourceCheckerTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = mulberry32(404);
  const cells = 4;
  const step = 512 / cells;

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const magenta = (x + y) % 2 === 0;
      ctx.fillStyle = magenta ? '#df1fb4' : '#14171f';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }

  // Subtle ceramic/matte plastic micro-grain and edge wear bevel hints
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(240,235,245,0.045)' : 'rgba(12,14,18,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(20, 22, 28, 0.35)';
  ctx.lineWidth = 4;
  for (let i = 1; i < cells; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(512, i * step);
    ctx.stroke();
  }

  return finalizeTexture(canvas, true);
}

export function createNameplateTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 128);
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, 1024, 128);

  // Thin top brass inlay rule
  ctx.fillStyle = '#c9963b';
  ctx.fillRect(28, 18, 968, 2);
  ctx.fillRect(28, 108, 968, 1);

  ctx.fillStyle = '#d9dee7';
  ctx.font = '700 38px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('M.I.K.E. // BACKSTAGE CONSOLE', 36, 65);

  ctx.fillStyle = '#c9963b';
  ctx.font = '600 22px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('GPOF 2027  |  W1-0352', 988, 66);

  return finalizeTexture(canvas, true);
}

export function createDossierTexture(code: string, title: string, accent: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 384);
  const rand = mulberry32(code.length * 91 + title.length * 17);

  ctx.fillStyle = accent ? '#25211d' : '#1b2029';
  ctx.fillRect(0, 0, 512, 384);

  // Linen paper grain
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(220,212,198,0.035)' : 'rgba(12,14,18,0.04)';
    ctx.fillRect(rand() * 512, rand() * 384, 3, 1);
  }

  ctx.strokeStyle = accent ? 'rgba(217,155,56,0.5)' : 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 476, 348);

  // Top header line
  ctx.fillStyle = accent ? '#e2aa4a' : '#8b95a6';
  ctx.font = '700 24px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText(code, 38, 62);

  ctx.fillStyle = '#e5e9f0';
  ctx.font = '700 32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title, 38, 114);

  // Subtle redacted/memo lines
  ctx.fillStyle = 'rgba(148,163,184,0.18)';
  ctx.fillRect(38, 152, 360, 10);
  ctx.fillRect(38, 178, 420, 10);
  ctx.fillRect(38, 204, 290, 10);

  ctx.fillStyle = accent ? 'rgba(217,155,56,0.32)' : 'rgba(148,163,184,0.14)';
  ctx.fillRect(38, 250, 210, 12);
  ctx.fillRect(38, 276, 320, 10);

  ctx.fillStyle = '#6c7788';
  ctx.font = '600 18px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('CASE FILE  W1-0352', 38, 338);

  return finalizeTexture(canvas, true);
}

export function createKeycapTexture(patched: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#1f2530';
  ctx.fillRect(0, 0, 512, 512);

  // Slight sculpted dish highlight
  const grad = ctx.createRadialGradient(256, 236, 40, 256, 256, 280);
  grad.addColorStop(0, 'rgba(220,226,236,0.08)');
  grad.addColorStop(1, 'rgba(12,15,20,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Border frame
  ctx.strokeStyle = patched ? 'rgba(52, 211, 153, 0.55)' : 'rgba(244, 63, 94, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 440, 440);

  ctx.fillStyle = '#e5e9f0';
  ctx.textAlign = 'center';
  ctx.font = '700 84px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('PLAY', 256, 224);

  ctx.fillStyle = patched ? '#34d399' : '#f43f5e';
  ctx.font = '700 58px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText(patched ? '< 2ms' : '200ms', 256, 326);

  ctx.fillStyle = '#9aa5b6';
  ctx.font = '600 24px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText(patched ? 'MIKE OVERRIDE' : 'BLOAT MODE', 256, 412);

  return finalizeTexture(canvas, true);
}

export function createTrackTrayTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 640);
  ctx.fillStyle = '#12161e';
  ctx.fillRect(0, 0, 1024, 640);

  // Fine engineering grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 640);
    ctx.stroke();
  }
  for (let y = 0; y <= 640; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Start pad
  ctx.strokeStyle = 'rgba(217, 155, 56, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 252, 118, 136);
  ctx.fillStyle = '#c9963b';
  ctx.font = '700 26px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('START', 76, 424);

  // 0.04u seam callout (placed cleanly left of barrier wall so front view reads it)
  ctx.fillStyle = '#df1fb4';
  ctx.font = '700 26px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('0.04u SEAM', 442, 118);

  // Goal ring
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(888, 286, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#34d399';
  ctx.font = '700 26px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('GOAL', 888, 384);

  return finalizeTexture(canvas, true);
}

export function createCartridgeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 640);
  ctx.fillStyle = '#181d26';
  ctx.fillRect(0, 0, 512, 640);

  // Subtle 1px-feel prismatic hairline referencing Hexline Set 19 Prismatic Tour
  const hair = ctx.createLinearGradient(28, 0, 484, 0);
  hair.addColorStop(0, '#c9963b');
  hair.addColorStop(0.5, '#68b5a0');
  hair.addColorStop(1, '#d99b38');
  ctx.fillStyle = hair;
  ctx.fillRect(28, 30, 456, 6);

  ctx.fillStyle = '#202633';
  ctx.fillRect(28, 56, 456, 360);

  ctx.strokeStyle = 'rgba(217, 155, 56, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 56, 456, 360);

  // Clean geometric hex emblem
  ctx.save();
  ctx.translate(256, 174);
  ctx.strokeStyle = '#eab354';
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(a) * 58;
    const y = Math.sin(a) * 58;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#eab354';
  ctx.fillRect(-30, -3, 60, 6);
  ctx.restore();

  ctx.fillStyle = '#eef1f6';
  ctx.textAlign = 'center';
  ctx.font = '700 68px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('HEXLINE', 256, 314);

  ctx.fillStyle = '#eab354';
  ctx.font = '600 24px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('SET 19  |  PATCH 19.2b', 256, 372);

  ctx.fillStyle = '#9aa5b6';
  ctx.font = '600 22px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('LIVE PROOF CARTRIDGE', 256, 480);

  ctx.fillStyle = '#6c7788';
  ctx.font = '500 18px "Cascadia Code", "SF Mono", Consolas, monospace';
  ctx.fillText('hexline-iota.vercel.app', 256, 520);

  // Bottom gold contact notches graphic
  ctx.fillStyle = '#b98934';
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(58 + i * 34, 578, 18, 42);
  }

  return finalizeTexture(canvas, true);
}

export function createStudioFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 1024);
  const grad = ctx.createRadialGradient(512, 512, 30, 512, 512, 480);
  grad.addColorStop(0, '#1a212c');
  grad.addColorStop(0.38, '#13171f');
  grad.addColorStop(0.75, '#0f1217');
  grad.addColorStop(1, '#0f1217');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  return finalizeTexture(canvas, true);
}

export interface OledTelemetryState {
  fps: number;
  vramMb: number;
  latencyMs: number;
  patched: boolean;
  seamOpen: boolean;
  deckSplit: boolean;
  stationLabel: string;
  corpBust: boolean;
}

export interface OledDisplayHandle {
  texture: THREE.CanvasTexture;
  update: (state: OledTelemetryState) => void;
}

export function createOledTelemetryDisplay(): OledDisplayHandle {
  const [canvas, ctx] = makeCanvas(512, 160);
  const texture = finalizeTexture(canvas, true);
  let lastKey = '';

  function update(s: OledTelemetryState) {
    const key = `${s.fps}|${s.vramMb}|${s.latencyMs}|${s.patched}|${s.seamOpen}|${s.deckSplit}|${s.stationLabel}|${s.corpBust}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, 512, 160);

    ctx.strokeStyle = s.corpBust ? '#f43f5e' : '#c9963b';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 496, 144);

    // Header bar
    ctx.fillStyle = s.corpBust ? 'rgba(244,63,94,0.22)' : 'rgba(201,150,59,0.14)';
    ctx.fillRect(10, 10, 492, 34);

    ctx.fillStyle = s.corpBust ? '#fb7185' : '#eab354';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (s.corpBust) {
      ctx.font = '700 14.5px "Cascadia Code", "SF Mono", Consolas, monospace';
      ctx.fillText('SIMULATED BLOAT: 14 FPS (MASCOT ONLY)', 18, 27);
    } else {
      ctx.font = '700 18px "Cascadia Code", "SF Mono", Consolas, monospace';
      ctx.fillText(`ACTIVE: ${s.stationLabel.toUpperCase()}`, 22, 27);
      ctx.textAlign = 'right';
      ctx.fillStyle = s.deckSplit ? '#eab354' : '#8b95a6';
      ctx.fillText(s.deckSplit ? 'DECKS: SPLIT' : 'DECKS: LOCKED', 490, 27);
    }

    // Telemetry columns (real viewport FPS stays smooth; bust readout is clearly labeled SIM)
    const cols: Array<{ label: string; value: string; color: string }> = [
      {
        label: s.corpBust ? 'REAL FPS' : 'FPS',
        value: String(s.fps),
        color: '#34d399',
      },
      {
        label: s.corpBust ? 'BUST VRAM' : 'VRAM',
        value: s.vramMb >= 10 ? `${s.vramMb.toLocaleString()}MB` : `${s.vramMb.toFixed(2)}MB`,
        color: s.corpBust ? '#f43f5e' : '#e5e9f0',
      },
      {
        label: 'INPUT',
        value: s.patched ? '<2ms' : `${s.latencyMs}ms`,
        color: s.patched ? '#34d399' : '#f43f5e',
      },
      {
        label: 'SEAM',
        value: s.seamOpen ? '0.04u' : 'SEALED',
        color: s.seamOpen ? '#df1fb4' : '#8b95a6',
      },
    ];

    cols.forEach((c, idx) => {
      const x = 26 + idx * 120;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#6c7788';
      ctx.font = '600 14px "Cascadia Code", "SF Mono", Consolas, monospace';
      ctx.fillText(c.label, x, 72);

      ctx.fillStyle = c.color;
      ctx.font = '700 22px "Cascadia Code", "SF Mono", Consolas, monospace';
      ctx.fillText(c.value, x, 112);
    });

    texture.needsUpdate = true;
  }

  return { texture, update };
}
