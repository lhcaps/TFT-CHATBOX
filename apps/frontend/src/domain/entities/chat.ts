// Pure domain entities for Chat, Codex cards, Coach spots, and SSE events.

import type { Mode, Role, UiLang } from './tft';
import type { BoardContextPayload } from './tacticalContext';

export interface Citation {
  id: string;
  source: string;
  heading: string;
  text: string;
  score: number;
}

export interface Message {
  role: Role;
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
}

/** Message from GET /sessions/{id}/messages */
export interface MessageOut {
  role: Role;
  content: string;
  citations?: Citation[];
}

export interface Session {
  id: string;
  title: string | null;
  mode: Mode;
  created_at: string;
}

export interface ChatOptions {
  sessionId?: string;
  message: string;
  mode: Mode;
  stream?: boolean;
  signal?: AbortSignal;
  entityFilter?: string;
  lang?: UiLang;
  boardContext?: BoardContextPayload;
  imageBase64?: string;
}

export type SSEEventType =
  | 'meta'
  | 'token'
  | 'done'
  | 'usage'
  | 'citation'
  | 'citation_start'
  | 'citation_progress'
  | 'citation_end'
  | 'error'
  | 'entity_card';

export interface SSEEvent {
  type: SSEEventType;
  data: Record<string, unknown>;
}

// ─── Coach Spot State ──────────────────────────────────────────────────────────

export interface CoachSpotState {
  stage: '2-1' | '3-2' | '4-2' | '5-1';
  tempo: 'win' | 'loss' | 'low_hp' | 'rich' | 'contested';
  playstyle: 'fast8' | 'reroll' | 'flex' | 'cap7';
  components: string[];
}

// ─── Structured Position Action from Coach / Local Ollama ────────────────────

export type PositionPresetKey =
  | 'anti_aoe'
  | 'anti_dive'
  | 'solo_tank'
  | 'same_side'
  | 'mirror'
  | 'standard';

export interface PositionAction {
  type: 'position_action';
  preset: PositionPresetKey;
  reason?: string;
}

// ─── Entity Card Types ─────────────────────────────────────────────────────────

export type EntityType = 'champion' | 'item' | 'trait' | 'augment';

export interface ChampionStatsCard {
  hp?: number | null;
  ad?: number;
  as?: number;
  armor?: number;
  mr?: number;
  mana?: string;
  range?: number;
  critChance?: number;
  critMultiplier?: number;
}

export interface ChampionUnlock {
  reqLevel?: number | null;
  category?: string;
  quest: string;
}

export interface ChampionScalingItem {
  label: string;
  values: string;
}

export interface ChampionCatalystLink {
  id: string;
  name: string;
  cost: number;
  icon?: string;
  reqLevel?: number | null;
  quest?: string;
}

export interface ChampionEntity {
  type: 'champion';
  id?: string;
  name: string;
  cost: number;
  traits: Array<{ name: string; count: number }>;
  ability: string;
  role: 'carry' | 'tank' | 'support' | 'flex';
  rawRole?: string;
  icon?: string;
  stats?: ChampionStatsCard;
  abilityScaling?: ChampionScalingItem[];
  specialNote?: string;
  unlock?: ChampionUnlock;
  unlocksUnits?: ChampionCatalystLink[];
}

export interface ItemCraftLink {
  id: string;
  name: string;
  tier: 'combined' | 'emblem';
  partnerName: string;
  icon?: string;
}

export interface ItemEntity {
  type: 'item';
  id?: string;
  name: string;
  tier?: 'component' | 'combined' | 'radiant' | 'artifact' | 'emblem';
  category: 'AD' | 'AP' | 'Tank' | 'Support' | 'Emblem';
  icon?: string;
  stats: string[];
  effect: string;
  recipe?: string[];
  crafts?: ItemCraftLink[];
  bestHolders?: string[];
}

export interface TraitEffectSummary {
  minUnits: number;
  text: string;
}

export interface TraitUnitChip {
  id: string;
  name: string;
  cost: number;
  icon?: string;
}

export interface TraitEntity {
  type: 'trait';
  id?: string;
  name: string;
  category?: string;
  icon?: string;
  count: number;
  breakpoints?: number[];
  bonus: string;
  effects?: TraitEffectSummary[];
  units?: TraitUnitChip[];
}

export interface AugmentEntity {
  type: 'augment';
  id?: string;
  name: string;
  tier: 'Silver' | 'Gold' | 'Prismatic';
  icon?: string;
  isHero?: boolean;
  isPrismaticTour?: boolean;
  effect: string;
  relatedChampions?: string[];
}

export type EntityCard = ChampionEntity | ItemEntity | TraitEntity | AugmentEntity;

export interface ContentBlock {
  kind: 'text' | 'comp' | 'entity' | 'position_action';
  raw: string;
  entity?: EntityCard;
  positionAction?: PositionAction;
}

// ─── Coach Types ───────────────────────────────────────────────────────────────

export interface LineOfPlay {
  name: string;
  econ?: string;
  items?: string[];
  timing?: string;
  risk?: string;
}

export interface PivotLine {
  name: string;
  timing: string;
  transferable?: string;
}

export interface Suggestion {
  text: string;
  type: 'champion' | 'item' | 'trait' | 'augment' | 'general';
}
