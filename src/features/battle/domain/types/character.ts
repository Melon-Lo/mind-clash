export const PLAYER_SIDES = ['playerA', 'playerB'] as const;

export type PlayerSide = (typeof PLAYER_SIDES)[number];

export const ATTRIBUTE_TYPES = ['water', 'fire', 'earth'] as const;

export type AttributeType = (typeof ATTRIBUTE_TYPES)[number];

/**
 * 角色各屬性攻擊力，以屬性名稱集中管理，方便未來擴充新屬性。
 */
export type ElementalAttackStats = Readonly<Record<AttributeType, number>>;

/**
 * 角色核心戰鬥數值（目前不設計 DEF 防禦力數值，防禦效果由指令互動規則決定）。
 */
export interface CharacterStats {
  readonly hp: number;
  readonly mp: number;
  readonly ep: number;
  readonly rp: number;
  readonly generalAtk: number;
  readonly elementalAtk: ElementalAttackStats;
}

/**
 * 參戰角色資料結構。
 */
export interface Character {
  readonly id: string;
  readonly name: string;
  readonly stats: CharacterStats;
}
