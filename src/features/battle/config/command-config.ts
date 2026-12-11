import type { Command, CommandPool, CommandType } from '../domain/types/command.ts';

/**
 * 目前已確認的五種戰鬥指令定義（對應規格第五節）。
 */
export const DEFAULT_COMMANDS: Readonly<Record<CommandType, Command>> = {
  AW: {
    type: 'AW',
    name: '水屬性攻擊',
    category: 'attack',
    attribute: 'water',
  },
  AF: {
    type: 'AF',
    name: '火屬性攻擊',
    category: 'attack',
    attribute: 'fire',
  },
  AE: {
    type: 'AE',
    name: '地屬性攻擊',
    category: 'attack',
    attribute: 'earth',
  },
  D: {
    type: 'D',
    name: '防禦',
    category: 'defend',
    attribute: null,
  },
  B: {
    type: 'B',
    name: '破防',
    category: 'break',
    attribute: null,
  },
};

/**
 * 規格第十節提供的測試範例指令庫配置（共 8 個可用指令）。
 */
export const DEFAULT_COMMAND_POOL: CommandPool = {
  AW: 2,
  AF: 2,
  AE: 2,
  D: 1,
  B: 1,
};

/**
 * TODO（尚未定案規則，見規格第九節與第十八節）：
 * 各指令所需預留與消耗的 EP 數值尚未定案，預設為 0，不自行假設平衡數值。
 * 可於單元測試或測試介面的規則參數面板中注入設定值進行驗證。
 */
export const DEFAULT_COMMAND_EP_COST: Readonly<Record<CommandType, number>> = {
  AW: 0,
  AF: 0,
  AE: 0,
  D: 1,
  B: 1,
};
