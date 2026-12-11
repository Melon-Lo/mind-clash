import type { AttributeType } from './character.ts';
import type { Command, CommandPool, CommandType } from './command.ts';
import type { Skill } from './skill.ts';

/**
 * 雙方每回合固定需排滿的最少指令格數（依戰鬥難度增減，至少 6 格）。
 */
export const MIN_REQUIRED_COMMAND_SLOTS = 6;

/**
 * 屬性相剋映射表：Key 屬性剋制 Value 屬性（例如 water -> fire）。
 */
export type AttributeAdvantageMap = Readonly<Record<AttributeType, AttributeType>>;

/**
 * 傷害計算參數設定。
 * 未定案數值由設定檔集中提供，核心引擎不寫死假設數值。
 */
export interface DamageConfig {
  /** 各屬性攻擊的基礎傷害（尚未定案，由 config 集中管理） */
  readonly baseAttackDamage: Readonly<Record<AttributeType, number>>;
  /**
   * Defend vs Break 時，以破防方通用攻擊力（generalAtk）計算破防傷害的倍率
   * （不使用獨立的破防基礎傷害數值；確切高於一般攻擊的倍率尚未定案，由 config 集中管理）
   */
  readonly defendVsBreakGeneralAtkMultiplier: number;
  /** 當角色於本次指令開始時 RP 為 0，受到 HP 傷害的倍率（已確認為 1.5，搭配 Math.ceil） */
  readonly rpZeroDamageMultiplier: number;
}

/**
 * 各種指令互動下的 RP 增減量設定（尚未定案數值集中於此）。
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
 * EP 預留消耗與互動回復設定（尚未定案數值集中於此）。
 */
export interface EpInteractionConfig {
  /** 各指令在謀略階段預留、交鋒階段執行時實際扣除的 EP 消耗量 */
  readonly commandCost: Readonly<Record<CommandType, number>>;
  /** 攻擊成功時回復的 EP 量（尚未定案） */
  readonly attackSuccessRecovery: number;
  /** Defend vs Break 破防方獲得的大量 EP 數量（尚未定案） */
  readonly defendVsBreakGain: number;
}

/**
 * 戰鬥系統完整設定結構，注入核心引擎以確保規則與數值資料分離。
 */
export interface BattleConfig {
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
