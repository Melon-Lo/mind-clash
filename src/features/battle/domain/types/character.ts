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
  /** 戰鬥開始時的當前數值（未指定時預設等於對應上限值） */
  readonly initialHp?: number;
  readonly initialMp?: number;
  readonly initialEp?: number;
  readonly initialRp?: number;
  readonly generalAtk: number;
  readonly elementalAtk: ElementalAttackStats;
  /** 猜招能力（Insight，0–10）：決定謀略階段能偵測到的敵方資訊比例（0%–100%） */
  readonly insight?: number;
  /** 暴擊率（Critical Hit Rate，0–100）：攻擊時觸發暴擊（1.5 倍傷害）的百分比機率 */
  readonly critRate?: number;
}

/**
 * 參戰角色資料結構。
 */
export interface Character {
  readonly id: string;
  readonly name: string;
  readonly stats: CharacterStats;
}
