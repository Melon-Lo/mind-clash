import type { AttributeType } from './character.ts';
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
  /** 額外加成的角色屬性攻擊力清單（依序加總角色的 elementalAtk） */
  readonly bonusAttributes?: readonly AttributeType[];
}

/**
 * 招式成功發動後回復自身資源（RP / EP / MP / HP）的效果設定。
 */
export interface RestoreResourceSkillEffect {
  readonly type: 'restore_rp' | 'restore_ep' | 'restore_mp' | 'restore_hp';
  readonly amount: number;
}

/**
 * 招式成功發動後進入「心眼」狀態（看清敵方下一回合的所有行動）。
 */
export interface GrantMindEyeSkillEffect {
  readonly type: 'grant_mind_eye';
}

export type SkillEffectConfig =
  | UnconfiguredSkillEffect
  | BonusDamageSkillEffect
  | RestoreResourceSkillEffect
  | GrantMindEyeSkillEffect;

/**
 * 招式靜態設定資料（與戰鬥引擎分離）。
 */
export interface Skill {
  readonly id: string;
  readonly name: string;
  readonly sequence: readonly CommandType[];
  readonly mpCost: number;
  readonly epCost?: number;
  readonly effects: readonly SkillEffectConfig[];
}
