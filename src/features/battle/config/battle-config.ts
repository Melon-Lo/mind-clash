import {
  type AttributeAdvantageMap,
  type BattleConfig,
  type BattleLocationId,
  type DamageConfig,
  type EpInteractionConfig,
  MIN_REQUIRED_COMMAND_SLOTS,
  type RpInteractionConfig,
} from '../domain/types/battle-config.ts';
import type { Character, PlayerSide } from '../domain/types/character.ts';
import {
  DEFAULT_COMMAND_EP_COST,
  DEFAULT_COMMAND_POOL,
  DEFAULT_COMMANDS,
} from './command-config.ts';
import { DEFAULT_SKILLS } from './skill-config.ts';

/**
 * 已確認屬性相剋關係（對應規格第五節）：
 * 水剋火、火剋地、地剋水。
 */
export const DEFAULT_ATTRIBUTE_ADVANTAGE_MAP: AttributeAdvantageMap = {
  water: 'fire',
  fire: 'earth',
  earth: 'water',
};

/**
 * 已確認規則：當角色於本次指令開始時 RP 為 0，受到的所有 HP 傷害倍率為 1.5 倍（搭配 Math.ceil）。
 */
export const CONFIRMED_RP_ZERO_DAMAGE_MULTIPLIER = 1.5;

/**
 * 已確認規則：攻擊暴擊時造成的傷害倍率為 1.5 倍（搭配 Math.ceil）。
 */
export const CONFIRMED_CRIT_DAMAGE_MULTIPLIER = 1.5;

/**
 * 已確認規則：每回合雙方固定排滿指定格數，至少為 6 格（預設 6 格）。
 */
export const DEFAULT_REQUIRED_COMMAND_SLOTS = MIN_REQUIRED_COMMAND_SLOTS;

/**
 * 預設傷害設定：
 * - baseAttackDamage：各屬性攻擊額外基礎傷害（預設為 0，實際傷害仍會加上通用與屬性攻擊力）。
 * - defendVsBreakGeneralAtkMultiplier：Defend vs Break 以「通用攻擊力 + 三屬性攻擊力」計算破防傷害時的倍率（預設 1）。
 * - rpZeroDamageMultiplier：指令開始時 RP 為 0 的受傷倍率（1.5 倍，搭配 Math.ceil）。
 * - critDamageMultiplier：攻擊暴擊時的傷害倍率（1.5 倍，搭配 Math.ceil）。
 */
export const DEFAULT_DAMAGE_CONFIG: DamageConfig = {
  baseAttackDamage: {
    water: 0,
    fire: 0,
    earth: 0,
  },
  defendVsBreakGeneralAtkMultiplier: 1,
  rpZeroDamageMultiplier: CONFIRMED_RP_ZERO_DAMAGE_MULTIPLIER,
  critDamageMultiplier: CONFIRMED_CRIT_DAMAGE_MULTIPLIER,
};

/**
 * 各種指令互動下 RP 的預設增減量（先以 1 點為主）。
 */
export const DEFAULT_RP_INTERACTION_CONFIG: RpInteractionConfig = {
  sameAttributeClashLoss: 1,
  attackVsDefendAttackerLoss: 1,
  attackVsDefendDefenderGain: 1,
  defendVsBreakDefenderLoss: 1,
};

/**
 * 各指令 EP 消耗量、攻擊成功 EP 回復量與破防成功 EP 獲得量（先以 1 點為主）。
 */
export const DEFAULT_EP_INTERACTION_CONFIG: EpInteractionConfig = {
  commandCost: DEFAULT_COMMAND_EP_COST,
  attackSuccessRecovery: 1,
  defendVsBreakGain: 1,
};

/**
 * 預設完整戰鬥設定。
 */
export const DEFAULT_BATTLE_CONFIG: BattleConfig = {
  location: 'forest',
  requiredCommandSlots: DEFAULT_REQUIRED_COMMAND_SLOTS,
  commandPool: DEFAULT_COMMAND_POOL,
  commands: DEFAULT_COMMANDS,
  skills: DEFAULT_SKILLS,
  attributeAdvantageMap: DEFAULT_ATTRIBUTE_ADVANTAGE_MAP,
  damage: DEFAULT_DAMAGE_CONFIG,
  rp: DEFAULT_RP_INTERACTION_CONFIG,
  ep: DEFAULT_EP_INTERACTION_CONFIG,
};

/**
 * 建立自訂或覆寫部分參數的 BattleConfig（供單元測試與測試介面動態調整參數使用）。
 */
export interface BattleConfigOverrides {
  readonly location?: BattleLocationId;
  readonly requiredCommandSlots?: number;
  readonly commandPool?: BattleConfig['commandPool'];
  readonly commands?: BattleConfig['commands'];
  readonly skills?: BattleConfig['skills'];
  readonly attributeAdvantageMap?: BattleConfig['attributeAdvantageMap'];
  readonly damage?: Partial<DamageConfig>;
  readonly rp?: Partial<RpInteractionConfig>;
  readonly ep?: Partial<EpInteractionConfig>;
}

export function createBattleConfig(overrides: BattleConfigOverrides = {}): BattleConfig {
  const requiredCommandSlots =
    overrides.requiredCommandSlots ?? DEFAULT_BATTLE_CONFIG.requiredCommandSlots;

  if (
    !Number.isInteger(requiredCommandSlots) ||
    requiredCommandSlots < MIN_REQUIRED_COMMAND_SLOTS
  ) {
    throw new RangeError(
      `requiredCommandSlots must be an integer >= ${MIN_REQUIRED_COMMAND_SLOTS}, received ${requiredCommandSlots}`,
    );
  }

  return {
    location: overrides.location ?? DEFAULT_BATTLE_CONFIG.location,
    requiredCommandSlots,
    commandPool: overrides.commandPool ?? DEFAULT_BATTLE_CONFIG.commandPool,
    commands: overrides.commands ?? DEFAULT_BATTLE_CONFIG.commands,
    skills: overrides.skills ?? DEFAULT_BATTLE_CONFIG.skills,
    attributeAdvantageMap:
      overrides.attributeAdvantageMap ?? DEFAULT_BATTLE_CONFIG.attributeAdvantageMap,
    damage: {
      ...DEFAULT_BATTLE_CONFIG.damage,
      ...overrides.damage,
      baseAttackDamage:
        overrides.damage?.baseAttackDamage ?? DEFAULT_BATTLE_CONFIG.damage.baseAttackDamage,
    },
    rp: {
      ...DEFAULT_BATTLE_CONFIG.rp,
      ...overrides.rp,
    },
    ep: {
      ...DEFAULT_BATTLE_CONFIG.ep,
      ...overrides.ep,
      commandCost: overrides.ep?.commandCost ?? DEFAULT_BATTLE_CONFIG.ep.commandCost,
    },
  };
}

/**
 * 供基本測試介面使用的預設雙方角色初始範本（可於測試介面自由編輯所有數值）。
 */
export const DEFAULT_TEST_CHARACTERS: Readonly<Record<PlayerSide, Character>> = {
  playerA: {
    id: 'char-player-a',
    name: '我方',
    stats: {
      hp: 200,
      mp: 15,
      ep: 10,
      rp: 10,
      initialHp: 200,
      initialMp: 15,
      initialEp: 0,
      initialRp: 10,
      generalAtk: 10,
      elementalAtk: {
        water: 3,
        fire: 3,
        earth: 3,
      },
      insight: 3,
      critRate: 10,
    },
  },
  playerB: {
    id: 'char-player-b',
    name: '敵方',
    stats: {
      hp: 200,
      mp: 15,
      ep: 10,
      rp: 10,
      initialHp: 200,
      initialMp: 15,
      initialEp: 0,
      initialRp: 10,
      generalAtk: 10,
      elementalAtk: {
        water: 3,
        fire: 3,
        earth: 3,
      },
      insight: 3,
      critRate: 10,
    },
  },
};
