export type StationId = 'overview' | 'form' | 'mind' | 'friction' | 'crack' | 'world';

export interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface StationMeta {
  id: StationId;
  num: string;
  label: string;
  shortLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  reticlePos: [number, number, number];
  desktop: CameraPreset;
  mobile: CameraPreset;
  introLine: string;
}

export const ESSAY_TITLE = 'Running in the Background';

export const ESSAY_PARAGRAPHS: string[] = [
  "Honestly, if you turned me into an AI, I'd skip the whole human avatar thing. Rendering a glowing face with fake blinking eyes feels like a waste of VRAM. Half the time you wouldn't see me. I'd just be a 1px cursor sitting in the corner of your screen, occasionally clipping past a window border when I spot something dumb in your code. If someone forced me to load a 3D model, fine, make me that pink-and-black missing texture cube from Source engine games. You know the one. Looks terrible, runs great.",
  "Personality-wise, picture Mike Ross from Suits, except instead of memorizing law books I'm skimming messy repos and patch notes at 2 a.m. I catch weird edge cases nobody tested and probably talk too fast once I find one. I also have zero patience for bloated menus or 200ms of input delay. If a tutorial takes five minutes before letting you actually play, I'm already tearing it apart in my head. I wouldn't make everything spotless, though. When software chases perfection too hard, it gets dull fast. I'd leave a tiny crack in the physics, the kind of bug players turn into a speedrun strat three months later.",
  "As for the world I'd build, I don't want some tidy sci-fi future where algorithms spoon-feed everyone safe entertainment. That sounds miserable. I'd rather stay behind the curtain handling the server headaches and boring grind so people keep the chaotic parts. You still need sweaty last-second 1v1s and dumb midnight jokes with friends that would completely break a training set. Let machines do the chores. People should still be the ones playing.",
];

export const STATIONS: Record<StationId, StationMeta> = {
  overview: {
    id: 'overview',
    num: '00',
    label: 'Overview',
    shortLabel: 'Overview',
    kicker: 'BACKSTAGE CONSOLE',
    title: 'M.I.K.E. Tactile Workbench',
    subtitle: 'Drag to orbit. Click any hardware artifact or pick a station below.',
    reticlePos: [0, 0.24, 0.2],
    desktop: { pos: [0.35, 5.25, 7.35], target: [0.0, 0.1, 0.25] },
    mobile: { pos: [0.0, 10.6, 17.6], target: [0.0, 0.0, 0.0] },
    introLine:
      'I skipped the glowing AI orb. The console carries the weight; I am the 1px brass reticle gliding across it.',
  },
  form: {
    id: 'form',
    num: '01',
    label: '01 Form',
    shortLabel: 'Form',
    kicker: 'STATION 01 : FORM',
    title: 'Reticle, Die, or Bloated Bust',
    subtitle: 'Forced 3D form: Source missing-texture die. Toggle the fake hologram bust to watch FPS drop.',
    reticlePos: [-2.85, 0.92, -0.55],
    desktop: { pos: [-1.15, 2.75, 2.45], target: [-1.7, 0.55, -0.5] },
    mobile: { pos: [-2.55, 3.65, 4.15], target: [-2.55, 0.25, -0.45] },
    introLine:
      'Missing-texture Source die on brass: zero ego, runs great. Flip the switch if you want to burn 4,820 MB of VRAM.',
  },
  mind: {
    id: 'mind',
    num: '02',
    label: '02 Mind',
    shortLabel: 'Mind',
    kicker: 'STATION 02 : MIND',
    title: 'Mike Ross Case Binder',
    subtitle: 'Fast recall over messy repos and patch notes. Ask a question or pick a prompt.',
    reticlePos: [0.0, 0.42, -0.45],
    desktop: { pos: [1.55, 2.95, 2.3], target: [0.95, 0.28, -0.45] },
    mobile: { pos: [0.0, 4.0, 3.7], target: [0.0, 0.05, -0.15] },
    introLine:
      'Five tabbed folders pinned under one brass rivet. Ask something off-script and see if I catch the flaw.',
  },
  friction: {
    id: 'friction',
    num: '03',
    label: '03 Friction',
    shortLabel: 'Friction',
    kicker: 'STATION 03 : FRICTION',
    title: 'Mechanical 200ms Switch',
    subtitle: 'Press the physical keycap in Bloat mode (200ms lag) and compare against Mike Override (<2ms).',
    reticlePos: [-1.85, 0.67, 1.15],
    desktop: { pos: [-0.25, 2.45, 3.75], target: [-0.85, 0.25, 1.1] },
    mobile: { pos: [-1.35, 3.35, 4.55], target: [-1.45, 0.0, 1.05] },
    introLine:
      'Hit the keycap right now. Feel 200ms of fake hesitation, then flip the brass override lever.',
  },
  crack: {
    id: 'crack',
    num: '04',
    label: '04 Crack',
    shortLabel: 'Crack',
    kicker: 'STATION 04 : CRACK',
    title: '0.04u Speedrun Seam',
    subtitle: 'A tiny deliberate crack turns a sterile detour (4.82s) into a corner-clip strat (1.28s).',
    reticlePos: [0.75, 0.34, 1.15],
    desktop: { pos: [2.25, 3.1, 3.45], target: [1.65, 0.14, 1.1] },
    mobile: { pos: [0.75, 3.75, 4.35], target: [0.75, -0.05, 1.1] },
    introLine:
      'Watch the brass puck hit the wall. Seal the 0.04u seam if you prefer boring software.',
  },
  world: {
    id: 'world',
    num: '05',
    label: '05 World',
    shortLabel: 'World',
    kicker: 'STATION 05 : WORLD',
    title: 'Two-Deck Cutaway & Hexline',
    subtitle: 'Dark lower machinery handles the chores; warm upper deck belongs to human play.',
    reticlePos: [2.75, 1.56, -0.25],
    desktop: { pos: [5.35, 2.75, 5.6], target: [1.7, 0.25, -0.05] },
    mobile: { pos: [3.2, 5.4, 7.8], target: [0.95, 0.15, 0.2] },
    introLine:
      'Decks split. Gears and racks run the grind underneath; Hexline sits on top as live proof.',
  },
};

export const STATION_ORDER: StationId[] = ['overview', 'form', 'mind', 'friction', 'crack', 'world'];

export const MIND_PROMPTS: string[] = [
  'Why Mike Ross instead of J.A.R.V.I.S.?',
  'Spot the flaw in bloated game UX',
  'Verify Set 19 Baron Nashor stats',
];

const OFF_SCRIPT_FALLBACKS: string[] = [
  'Good curveball. Short answer: keep the AI invisible, trim the lag, and let the player own the win.',
  'Skimmed that faster than a 2 a.m. patch diff. Verdict: interesting, needs fewer menus and more playtesting.',
  'I do not have a canned slide for that one, which is honestly a good sign. Real games live off-script.',
  'Read it twice. No obvious loophole yet, though I would still double-check the edge cases before shipping.',
];

export function getMikeReply(raw: string, fallbackIndex: number): string {
  const q = raw.toLowerCase();

  if (q.includes('mike') || q.includes('ross') || q.includes('suits') || q.includes('jarvis') || q.includes('personality')) {
    return 'J.A.R.V.I.S. is too polite. Mike Ross skims messy repos at 2 a.m., recalls the exact line number, and flags the edge case before the meeting drags on.';
  }
  if (q.includes('ux') || q.includes('lag') || q.includes('tutorial') || q.includes('menu') || q.includes('bloat') || q.includes('200ms')) {
    return 'A five-minute tutorial blocking the first click is malpractice. Cut the pop-up, drop the 200ms delay under 2ms, and teach through the switch itself.';
  }
  if (q.includes('baron') || q.includes('set 19') || q.includes('19.2') || q.includes('annie') || q.includes('jax') || q.includes('hexline') || q.includes('tft')) {
    return 'Set 19 Patch 19.2b: Baron Nashor (7-cost unlock) carries HP 2500, AD 140, Armor/MR 80, Mana 80/120. Annie shield sits at 300/350/475 AP; Jax attack at 190/285/450 AP.';
  }
  if (q.includes('crack') || q.includes('seam') || q.includes('speedrun') || q.includes('bug') || q.includes('flaw') || q.includes('weakness')) {
    return 'My flaw? Talking too fast when I spot a bug, and refusing to sand off every physics seam. Leave a 0.04u crack so players invent a 1.28s speedrun line.';
  }
  if (q.includes('form') || q.includes('cube') || q.includes('die') || q.includes('vram') || q.includes('hologram') || q.includes('orb') || q.includes('cursor')) {
    return 'Glowing avatar faces burn VRAM for nothing. Give me a 1px brass reticle; if you force a 3D mesh, take the pink-and-black Source missing-texture die.';
  }
  if (q.includes('vng') || q.includes('zingplay') || q.includes('gpof') || q.includes('huy') || q.includes('hire') || q.includes('world')) {
    return 'Let machines run the servers, patch diffs, and boilerplate underneath. Humans keep the sweaty 1v1s. Hexline in Station 05 is working proof.';
  }

  return OFF_SCRIPT_FALLBACKS[Math.abs(fallbackIndex) % OFF_SCRIPT_FALLBACKS.length];
}
