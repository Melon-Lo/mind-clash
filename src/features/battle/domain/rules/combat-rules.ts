import type { BattleConfig } from '../types/battle-config.ts';
import type {
  Command,
  CommandCategory,
  CommandInteractionType,
  CommandType,
} from '../types/command.ts';

const INTERACTION_MATRIX: Readonly<
  Record<CommandCategory, Readonly<Record<CommandCategory, CommandInteractionType>>>
> = {
  attack: {
    attack: 'attack_vs_attack',
    defend: 'attack_vs_defend',
    break: 'attack_vs_break',
  },
  defend: {
    attack: 'attack_vs_defend',
    defend: 'defend_vs_defend',
    break: 'defend_vs_break',
  },
  break: {
    attack: 'attack_vs_break',
    defend: 'defend_vs_break',
    break: 'break_vs_break',
  },
};

/**
 * 從集中設定中取得指令定義。
 */
export function getCommandDefinition(commandType: CommandType, config: BattleConfig): Command {
  return config.commands[commandType];
}

/**
 * 取得指令所屬分類（attack / defend / break）。
 */
export function getCommandCategory(
  commandType: CommandType,
  config: BattleConfig,
): CommandCategory {
  return getCommandDefinition(commandType, config).category;
}

/**
 * 依據雙方指令分類，透過對稱查詢表判定六種指令互動類型。
 */
export function classifyCommandInteraction(
  commandA: CommandType,
  commandB: CommandType,
  config: BattleConfig,
): CommandInteractionType {
  const categoryA = getCommandCategory(commandA, config);
  const categoryB = getCommandCategory(commandB, config);
  return INTERACTION_MATRIX[categoryA][categoryB];
}
