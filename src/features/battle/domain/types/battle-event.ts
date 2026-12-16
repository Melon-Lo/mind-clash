import type { PlayerSide } from './character.ts';
import type { AttributeMatchupResult, CommandInteractionType, CommandType } from './command.ts';
import type { ResourceBalance, ResourceReservation } from './resource.ts';
import type { SkillEffectConfig } from './skill.ts';

/**
 * 戰鬥勝負與狀態結果（對應規格第十二節與第十四節）：
 * - in_progress：戰鬥進行中
 * - winner：某一方獲勝
 * - undecided：雙方同時 HP 歸零等尚未定案規則，保留明確未定狀態，不自行視為平手或任一方獲勝
 */
export type BattleOutcome =
  | { readonly status: 'in_progress' }
  | { readonly status: 'winner'; readonly winner: PlayerSide }
  | {
      readonly status: 'undecided';
      readonly reason: 'simultaneous_hp_zero';
    };

/**
 * 單一角色在指令結算前後的資源狀態快照。
 */
export interface FighterResourceSnapshot {
  readonly hp: number;
  readonly rp: number;
  readonly mp: ResourceBalance;
  readonly ep: ResourceBalance;
}

/**
 * 單次受到的 HP 傷害明細，明確記錄「指令開始時 RP」與「是否套用 1.5 倍倍率」。
 */
export interface DamageBreakdown {
  readonly rawDamage: number;
  readonly rpAtStepStart: number;
  readonly rpZeroMultiplierApplied: boolean;
  readonly criticalHitApplied: boolean;
  readonly multiplier: number;
  readonly finalDamage: number;
}

export const SKILL_FAILURE_REASONS = ['no_succeeded_command', 'took_hp_damage'] as const;

export type SkillFailureReason = (typeof SKILL_FAILURE_REASONS)[number];

/**
 * 招式在最後一個組成指令結算後的判定紀錄。
 */
export interface SkillEvaluationRecord {
  readonly reservationId: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly startSlot: number;
  readonly endSlot: number;
  readonly triggered: boolean;
  readonly failureReasons: readonly SkillFailureReason[];
  readonly mpConsumed: number;
  readonly mpReleased: number;
  readonly appliedEffects: readonly SkillEffectConfig[];
}

/**
 * 單方在單一指令位置結算後的完整數據紀錄。
 */
export interface FighterStepEventData {
  readonly commandType: CommandType;
  readonly commandSucceeded: boolean;
  readonly attackSucceeded: boolean;
  readonly damageTaken: DamageBreakdown;
  readonly hpDelta: number;
  readonly rpDelta: number;
  readonly epConsumed: number;
  readonly epRecovered: number;
  readonly epDelta: number;
  readonly mpConsumed: number;
  readonly mpReleased: number;
  readonly mpDelta: number;
  readonly triggeredSkill: boolean;
  readonly skillEvaluations: readonly SkillEvaluationRecord[];
  readonly before: FighterResourceSnapshot;
  readonly after: FighterResourceSnapshot;
}

/**
 * 每次指令結算產生的結構化戰鬥事件（對應規格第十五節 BattleEvent）。
 * 不依賴顯示文字，可供 UI 呈現或完整重播戰鬥。
 */
export interface BattleEvent {
  readonly roundNumber: number;
  readonly stepIndex: number;
  readonly slotIndex: number;
  readonly interactionType: CommandInteractionType;
  /** Attack vs Attack 時記錄 playerA 對 playerB 的屬性相剋關係；非雙攻互動為 null */
  readonly attributeMatchupForPlayerA: AttributeMatchupResult | null;
  readonly fighters: Readonly<Record<PlayerSide, FighterStepEventData>>;
  /** 若本步結束後戰鬥終止，記錄雙方自動釋放的未執行預留資源 */
  readonly releasedReservationsOnBattleEnd: Readonly<
    Record<PlayerSide, readonly ResourceReservation[]>
  >;
  readonly outcomeAfterStep: BattleOutcome;
}
