import type { CommandType } from './command.ts';

/**
 * 尚未定案的招式效果佔位結構（見規格第八節與第十八節）。
 * 未來定案後可透過 Discriminated Union 擴充具體招式效果型別，不需改動引擎架構。
 */
export interface UnconfiguredSkillEffect {
  readonly type: 'unconfigured';
  readonly note?: string;
}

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
