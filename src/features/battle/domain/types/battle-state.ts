import type { BattleConfig } from './battle-config.ts';
import type { BattleEvent, BattleOutcome } from './battle-event.ts';
import type { BattlePlan } from './battle-plan.ts';
import type { Character, PlayerSide } from './character.ts';
import type { ResourceBalance } from './resource.ts';

export type { BattleOutcome };

export const BATTLE_PHASES = ['strategy', 'clash', 'finished'] as const;

export type BattlePhase = (typeof BATTLE_PHASES)[number];

/**
 * 單一參戰方在戰鬥過程中的即時狀態（不可變資料結構）。
 */
export interface FighterBattleState {
  readonly side: PlayerSide;
  readonly character: Character;
  readonly hp: number;
  readonly rp: number;
  readonly mp: ResourceBalance;
  readonly ep: ResourceBalance;
  readonly plan: BattlePlan | null;
  /** 是否處於「心眼」狀態（看清敵方下一回合的所有行動） */
  readonly mindEyeActive?: boolean;
}

/**
 * 整場戰鬥的核心狀態（對應規格第十四節 BattleState）。
 */
export interface BattleState {
  readonly roundNumber: number;
  readonly phase: BattlePhase;
  readonly config: BattleConfig;
  readonly currentSlotIndex: number;
  readonly totalSlots: number;
  readonly fighters: Readonly<Record<PlayerSide, FighterBattleState>>;
  readonly events: readonly BattleEvent[];
  readonly outcome: BattleOutcome;
}

/**
 * 戰鬥引擎單步或完整結算後的回傳結果（對應規格第十四節與第十九節 BattleResult）。
 */
export interface BattleResult {
  readonly state: BattleState;
  readonly lastEvent: BattleEvent | null;
  readonly events: readonly BattleEvent[];
  readonly outcome: BattleOutcome;
  readonly isFinished: boolean;
}
