import type { CommandType } from './command.ts';

/**
 * 無額外數值效果的招式效果佔位結構（僅記錄備註說明）。
 */
export interface UnconfiguredSkillEffect {
  readonly type: 'unconfigured';
  readonly note?: string;
}

/**
 * 招式成功發動後對對手造成額外 HP 傷害的效果設定。
 */
export interface BonusDamageSkillEffect {
  readonly type: 'bonus_damage';
  readonly amount: number;
}

export type SkillEffectConfig = UnconfiguredSkillEffect | BonusDamageSkillEffect;

/**
 * 招式靜態設定資料（與戰鬥引擎分離）。
 */
export interface Skill {
  readonly id: string;
  readonly name: string;
  readonly sequence: readonly CommandType[];
  readonly mpCost: number;
  readonly effects: readonly SkillEffectConfig[];
}
