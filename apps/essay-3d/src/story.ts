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
  hoverLabel: string;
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
    hoverLabel: 'Overview',
    kicker: 'BACKSTAGE CONSOLE',
    title: 'M.I.K.E. Tactile Workbench',
    subtitle: 'Drag to orbit. Click any part on the deck.',
    reticlePos: [0, 0.24, 0.2],
    desktop: { pos: [0.35, 5.25, 7.35], target: [0.0, 0.1, 0.25] },
    mobile: { pos: [0.0, 11.4, 19.2], target: [0.0, 0.0, 0.0] },
    introLine: 'Skipped the glowing avatar. I live in the 1px brass reticle; the bench does the talking.',
  },
  form: {
    id: 'form',
    num: '01',
    label: '01 Form',
    shortLabel: 'Form',
    hoverLabel: '01 · Form & VRAM',
    kicker: 'STATION 01',
    title: 'Source Die vs. 4K Holo-Pengu',
    subtitle: 'Forced 3D model: pink-and-black Source cube. Flip the switch if you want to see mascot bloat.',
    reticlePos: [-2.85, 0.92, -0.55],
    desktop: { pos: [-1.15, 2.75, 2.45], target: [-1.7, 0.55, -0.5] },
    mobile: { pos: [-2.55, 3.65, 4.15], target: [-2.55, 0.25, -0.45] },
    introLine: 'Pink-and-black checker cube looks awful and runs great. Flip the brass switch if you really want the glowing bird.',
  },
  mind: {
    id: 'mind',
    num: '02',
    label: '02 Mind',
    shortLabel: 'Mind',
    hoverLabel: '02 · Mike Ross Files',
    kicker: 'STATION 02',
    title: 'Mike Ross Case Files',
    subtitle: 'Skims ugly repos at 2 a.m. and remembers the weird edge case you forgot.',
    reticlePos: [0.0, 0.42, -0.45],
    desktop: { pos: [1.55, 2.95, 2.3], target: [0.95, 0.28, -0.45] },
    mobile: { pos: [0.0, 4.0, 3.7], target: [0.0, 0.05, -0.15] },
    introLine: 'Binder is open. Tap a question or throw something sideways at me.',
  },
  friction: {
    id: 'friction',
    num: '03',
    label: '03 Friction',
    shortLabel: 'Friction',
    hoverLabel: '03 · Test 200ms Lag',
    kicker: 'STATION 03',
    title: '200ms Lag Switch',
    subtitle: 'Mash the keycap on Bloat first, then flip the brass lever and feel the difference.',
    reticlePos: [-1.85, 0.67, 1.15],
    desktop: { pos: [-0.25, 2.45, 3.75], target: [-0.85, 0.25, 1.1] },
    mobile: { pos: [-1.35, 3.35, 4.55], target: [-1.45, 0.0, 1.05] },
    introLine: 'Go on, hit PLAY. That sticky pause is why people alt-F4 before match one.',
  },
  crack: {
    id: 'crack',
    num: '04',
    label: '04 Crack',
    shortLabel: 'Crack',
    hoverLabel: '04 · 0.04u Seam Clip',
    kicker: 'STATION 04',
    title: '0.04u Speedrun Seam',
    subtitle: 'Leave one tiny gap in the wall and watch players break the intended route wide open.',
    reticlePos: [0.75, 0.34, 1.15],
    desktop: { pos: [2.25, 3.1, 3.45], target: [1.65, 0.14, 1.1] },
    mobile: { pos: [0.75, 3.75, 4.35], target: [0.75, -0.05, 1.1] },
    introLine: 'Four-second walk around the wall, or 1.28 seconds straight through the crack. Easy choice.',
  },
  world: {
    id: 'world',
    num: '05',
    label: '05 World',
    shortLabel: 'World',
    hoverLabel: '05 · Split World + Hexline',
    kicker: 'STATION 05',
    title: 'Chores Below, Play on Top',
    subtitle: 'Gears grind out the boring backend work underneath. Hexline sits upstairs next to Featherknight Pengu.',
    reticlePos: [2.75, 1.56, -0.25],
    desktop: { pos: [5.65, 2.75, 5.8], target: [2.12, 0.25, -0.1] },
    mobile: { pos: [3.2, 5.4, 7.8], target: [0.95, 0.15, 0.2] },
    introLine: 'Servers and scrapers stay under the floorboards. The Pengu trophy and Hexline live up top.',
  },
};

export const STATION_ORDER: StationId[] = ['overview', 'form', 'mind', 'friction', 'crack', 'world'];

export const MIND_PROMPTS: string[] = [
  'Why Mike Ross instead of J.A.R.V.I.S.?',
  'What ruins a game menu fastest?',
  'Baron Nashor stats on Patch 19.2b?',
];

export const DUPLICATE_QUIPS: string[] = [
  'Already covered that one. Scroll up, or ask me something harder.',
  'Same question, same answer. Try catching me off-script instead.',
  'Still right there in the log above. Got a tougher one?',
];

export const HOLO_PENGU_ON_LINE =
  'Look, Pengu is iconic. Still not burning 4.8 GB of your VRAM just so a bird can blink at you while you roll down at 4-2.';

export const HOLO_PENGU_OFF_LINE =
  'Back to the checker cube. Pengu looks way better as a brass figurine over in Station 05 anyway.';

const OFF_SCRIPT_FALLBACKS: string[] = [
  'Huh, fair question. My default rule stays the same: kill the delay, keep the weird fun bits.',
  'No prewritten line for that one. Good. Most real design calls happen off the doc anyway.',
  'Checked twice. Nothing obviously broken there, though I would still playtest it on bad Wi-Fi.',
  'Interesting angle. Honestly I would just build a rough prototype and hand it to ten angry players.',
];

export function getMikeReply(raw: string, fallbackIndex: number): string {
  const q = raw.toLowerCase();

  if (q.includes('mike') || q.includes('ross') || q.includes('suits') || q.includes('jarvis') || q.includes('personality')) {
    return 'J.A.R.V.I.S. sounds like a luxury hotel concierge. I want someone who actually remembers line 412 of a messy repo at 2 a.m. and says plainly when a plan has a hole in it.';
  }
  if (q.includes('ux') || q.includes('lag') || q.includes('tutorial') || q.includes('menu') || q.includes('bloat') || q.includes('200ms') || q.includes('ruin')) {
    return 'Pop-ups blocking the first click. Add 200ms of mushy input delay on top and I am already closing the tab before round one.';
  }
  if (q.includes('baron') || q.includes('set 19') || q.includes('19.2') || q.includes('annie') || q.includes('jax') || q.includes('hexline') || q.includes('tft')) {
    return 'Patch 19.2b straight from CommunityDragon: Baron Nashor is a 7-cost unlock (2500 HP, 140 AD, 80 Armor/MR, 80/120 Mana). Annie shield got shaved to 300/350/475 AP and Jax hit to 190/285/450 AP.';
  }
  if (q.includes('crack') || q.includes('seam') || q.includes('speedrun') || q.includes('bug') || q.includes('flaw') || q.includes('weakness')) {
    return 'Probably talking too fast the second I spot a weird edge case. Also I refuse to patch every harmless physics gap. That 0.04u seam in Station 04 is way more fun than a sterile wall.';
  }
  if (q.includes('form') || q.includes('cube') || q.includes('die') || q.includes('vram') || q.includes('hologram') || q.includes('pengu') || q.includes('bird')) {
    return HOLO_PENGU_ON_LINE;
  }
  if (q.includes('vng') || q.includes('zingplay') || q.includes('gpof') || q.includes('huy') || q.includes('hire') || q.includes('world')) {
    return 'Let background scripts eat the server grind and patch diffing. Humans should keep the messy 1v1s. Hexline in Station 05 is the actual working proof.';
  }

  return OFF_SCRIPT_FALLBACKS[Math.abs(fallbackIndex) % OFF_SCRIPT_FALLBACKS.length];
}
