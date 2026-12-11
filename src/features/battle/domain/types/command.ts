import type { AttributeType } from './character.ts';

export const COMMAND_TYPES = ['AW', 'AF', 'AE', 'D', 'B'] as const;

export type CommandType = (typeof COMMAND_TYPES)[number];

export const ATTACK_COMMAND_TYPES = ['AW', 'AF', 'AE'] as const;

export type AttackCommandType = (typeof ATTACK_COMMAND_TYPES)[number];

export const COMMAND_CATEGORIES = ['attack', 'defend', 'break'] as const;

export type CommandCategory = (typeof COMMAND_CATEGORIES)[number];

/**
 * 單一指令的靜態定義資料。
 */
export interface Command {
  readonly type: CommandType;
  readonly name: string;
  readonly category: CommandCategory;
  readonly attribute: AttributeType | null;
}

/**
 * 指令庫設定：各指令在本場戰鬥可用的數量上限。
 */
export type CommandPool = Readonly<Record<CommandType, number>>;

/**
 * 交鋒階段雙方的六種指令互動類型。
 */
export const COMMAND_INTERACTION_TYPES = [
  'attack_vs_attack',
  'attack_vs_defend',
  'attack_vs_break',
  'defend_vs_defend',
  'defend_vs_break',
  'break_vs_break',
] as const;

export type CommandInteractionType = (typeof COMMAND_INTERACTION_TYPES)[number];

/**
 * 屬性相剋判定結果（以主動比較方對另一方的視角表示）。
 */
export type AttributeMatchupResult = 'advantage' | 'disadvantage' | 'same';
