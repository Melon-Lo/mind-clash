import type { AttributeType } from './character.ts';
import type { Command, CommandPool, CommandType } from './command.ts';
import type { Skill } from './skill.ts';

/**
 * 支援的戰鬥場地識別碼。
 */
export const BATTLE_LOCATION_IDS = ['forest'] as const;

export type BattleLocationId = (typeof BATTLE_LOCATION_IDS)[number];

/**
 * 雙方每回合固定需排滿的最少指令格數（依戰鬥難度增減，至少 6 格）。
 */
export const MIN_REQUIRED_COMMAND_SLOTS = 6;

/**
 * 屬性相剋映射表：Key 屬性剋制 Value 屬性（例如 water -> fire）。
 */
export type AttributeAdvantageMap = Readonly<Record<AttributeType, AttributeType>>;

/**
 * 傷害計算參數設定，由設定檔集中提供以維持引擎與數值分離。
 */
export interface DamageConfig {
  /** 各屬性攻擊額外加成的基礎傷害 */
  readonly baseAttackDamage: Readonly<Record<AttributeType, number>>;
  /**
   * Defend vs Break 時，以「通用攻擊力 + 三屬性攻擊力」計算破防傷害的倍率
   */
  readonly defendVsBreakGeneralAtkMultiplier: number;
  /** 當角色於本次指令開始時 RP 為 0 時，受到 HP 傷害的倍率（搭配 Math.ceil 無條件進位） */
  readonly rpZeroDamageMultiplier: number;
  /** 攻擊暴擊時的傷害倍率（預設 1.5 倍，搭配 Math.ceil 無條件進位） */
  readonly critDamageMultiplier: number;
}

/**
 * 各種指令互動下的 RP 增減量設定。
 * 欄位均以「正數變化量（幅度）」表達，由引擎依規則決定扣除或增加。
 */
export interface RpInteractionConfig {
  /** 同屬性攻擊時減少的 RP 量 */
  readonly sameAttributeClashLoss: number;
  /** Attack vs Defend 時，攻擊方減少的 RP 量 */
  readonly attackVsDefendAttackerLoss: number;
  /** Attack vs Defend 時，防禦方增加的 RP 量 */
  readonly attackVsDefendDefenderGain: number;
  /** Defend vs Break 時，防禦方減少的 RP 量 */
  readonly defendVsBreakDefenderLoss: number;
}

/**
 * EP 預留消耗與互動回復設定。
 */
export interface EpInteractionConfig {
  /** 各指令在謀略階段預留、交鋒階段執行時實際扣除的 EP 消耗量 */
  readonly commandCost: Readonly<Record<CommandType, number>>;
  /** 攻擊成功時回復的 EP 量 */
  readonly attackSuccessRecovery: number;
  /** Defend vs Break 破防方獲得的 EP 數量 */
  readonly defendVsBreakGain: number;
}

/**
 * 戰鬥系統完整設定結構，注入核心引擎以確保規則與數值資料分離。
 */
export interface BattleConfig {
  /** 戰鬥場地識別碼（預設為 'forest'） */
  readonly location?: BattleLocationId;
  /** 每回合雙方必須固定排滿的指令格數（不可多亦不可少，至少 6 格） */
  readonly requiredCommandSlots: number;
  /** 雙方謀略階段可用的指令庫數量上限 */
  readonly commandPool: CommandPool;
  /** 所有指令定義表 */
  readonly commands: Readonly<Record<CommandType, Command>>;
  /** 所有可用招式設定列表 */
  readonly skills: readonly Skill[];
  /** 屬性相剋設定表 */
  readonly attributeAdvantageMap: AttributeAdvantageMap;
  /** 傷害相關參數 */
  readonly damage: DamageConfig;
  /** RP 增減相關參數 */
  readonly rp: RpInteractionConfig;
  /** EP 消耗與回復相關參數 */
  readonly ep: EpInteractionConfig;
}
