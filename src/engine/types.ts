// Định nghĩa các kiểu dữ liệu dùng chung cho toàn bộ engine, UI và simulator

export type StatusType = 'overclock' | 'memory_leak' | 'firewall';

export type StatusMap = Record<StatusType, number>;

export type CardType = 'attack' | 'skill' | 'power';

export type CardRarity = 'starter' | 'common' | 'uncommon' | 'rare';

export type CardTarget = 'enemy' | 'all_enemies' | 'self';

export type CardColorToken = 'pink' | 'cyan' | 'lime' | 'yellow';

// Các hiệu ứng nguyên tử của lá bài (data-driven)
export type CardEffect =
  | {
      kind: 'damage';
      amount: number;
      times?: number;
      scaleStatus?: StatusType;
      scaleMultiplier?: number;
    }
  | {
      kind: 'block';
      amount: number;
      scaleStatus?: StatusType;
      scaleMultiplier?: number;
    }
  | {
      kind: 'apply_status';
      status: StatusType;
      amount: number;
      to: 'target' | 'self' | 'all_enemies';
    }
  | {
      kind: 'consume_status_damage';
      status: StatusType;
      damagePerStack: number;
    }
  | {
      kind: 'draw';
      amount: number;
    }
  | {
      kind: 'gain_energy';
      amount: number;
    }
  | {
      kind: 'heal';
      amount: number;
    }
  | {
      kind: 'damage_equal_block';
    }
  | {
      kind: 'double_status';
      status: StatusType;
      to: 'target' | 'self';
    }
  | {
      kind: 'purge_self_leak';
      blockPerStack: number;
    };

export interface CardDefinition {
  id: string;
  name: string;
  cost: number;
  type: CardType;
  rarity: CardRarity;
  target: CardTarget;
  color: CardColorToken;
  icon: string;
  description: string;
  effects: CardEffect[];
  exhaust?: boolean;
  retain?: boolean;
  oncePerTurn?: boolean;
}

export interface CardInstance {
  uid: string;
  defId: string;
}

export type RelicTrigger =
  | 'on_battle_start'
  | 'on_turn_start'
  | 'on_card_played'
  | 'on_status_applied'
  | 'on_victory';

export interface RelicDefinition {
  id: string;
  name: string;
  description: string;
  trigger: RelicTrigger;
  color: CardColorToken;
  icon: string;
}

export type EnemyIntentKind =
  | 'attack'
  | 'multi_attack'
  | 'defend'
  | 'buff_overclock'
  | 'debuff_leak'
  | 'firewall_stance'
  | 'attack_and_leak'
  | 'attack_and_defend';

export interface EnemyIntent {
  kind: EnemyIntentKind;
  value: number;
  hits?: number;
  secondaryValue?: number;
  label: string;
}

export type EnemyTier = 'normal' | 'elite' | 'boss';

export interface EnemyDefinition {
  id: string;
  name: string;
  tier: EnemyTier;
  maxHp: number;
  spriteKey: string;
  color: CardColorToken;
  pattern: EnemyIntent[];
}

export interface EnemyInstance {
  uid: string;
  defId: string;
  name: string;
  tier: EnemyTier;
  spriteKey: string;
  color: CardColorToken;
  hp: number;
  maxHp: number;
  block: number;
  statuses: StatusMap;
  intentIndex: number;
  currentIntent: EnemyIntent;
}

export type MapNodeType =
  | 'combat'
  | 'elite'
  | 'rest'
  | 'treasure'
  | 'mystery'
  | 'boss';

export interface MapNode {
  id: string;
  row: number;
  col: number;
  type: MapNodeType;
  nextIds: string[];
  visited: boolean;
}

export interface RunMap {
  seed: number;
  rows: number;
  nodes: MapNode[];
  currentNodeId: string | null;
}

export interface CombatFxEvent {
  id: number;
  kind: 'damage' | 'block' | 'status' | 'heal' | 'enemy_attack' | 'card_play';
  targetId: string;
  value: number;
  label: string;
  tone: CardColorToken;
}

export interface CombatState {
  turn: number;
  playerHp: number;
  playerMaxHp: number;
  playerBlock: number;
  energy: number;
  maxEnergy: number;
  playerStatuses: StatusMap;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  enemies: EnemyInstance[];
  cardsPlayedThisTurn: number;
  damageDealtThisTurn: number;
  playedCardIdsThisTurn: string[];
  isOver: boolean;
  outcome: 'ongoing' | 'victory' | 'defeat';
  fxQueue: CombatFxEvent[];
  combatLog: string[];
}

export interface DraftReward {
  cards: CardDefinition[];
  relic?: RelicDefinition;
  bonusHpOnSkip: number;
}

export interface MysteryChoice {
  id: string;
  label: string;
  description: string;
}

export interface MysteryEvent {
  id: string;
  title: string;
  prompt: string;
  choices: MysteryChoice[];
}

export type RunPhase =
  | 'map'
  | 'combat'
  | 'draft'
  | 'rest'
  | 'treasure'
  | 'mystery'
  | 'victory'
  | 'defeat';

export interface RunStats {
  floorsCleared: number;
  enemiesDefeated: number;
  cardsPlayed: number;
  totalDamageDealt: number;
  highestSingleTurnDamage: number;
  maxCardsInOneTurn: number;
}

export interface RunState {
  seed: number;
  phase: RunPhase;
  playerHp: number;
  playerMaxHp: number;
  maxEnergy: number;
  deck: CardInstance[];
  relics: string[];
  map: RunMap;
  combat: CombatState | null;
  draft: DraftReward | null;
  mystery: MysteryEvent | null;
  lastNotice: string | null;
  stats: RunStats;
}
