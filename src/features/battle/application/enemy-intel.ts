import type { BattleConfig } from '../domain/types/battle-config.ts';
import type { FighterBattleState } from '../domain/types/battle-state.ts';
import { COMMAND_TYPES, type CommandType } from '../domain/types/command.ts';
import type { Skill } from '../domain/types/skill.ts';
import type { SkillPlacementInput } from './battle-planner.ts';

export const ENEMY_STAT_KEYS = ['hp', 'rp', 'mp', 'ep'] as const;
export type EnemyStatKey = (typeof ENEMY_STAT_KEYS)[number];
const REVEALABLE_STAT_KEYS = ['rp', 'mp', 'ep'] as const;

export interface EnemyRoundPlan {
  readonly planInput: {
    readonly commands: readonly CommandType[];
    readonly skillPlacements: readonly SkillPlacementInput[];
  };
  readonly slotRevealOrder: readonly number[];
  readonly poolRevealOrder: readonly CommandType[];
  readonly skillRevealOrder: readonly number[];
  readonly statRevealOrder: readonly EnemyStatKey[];
}

export type EnemyPoolIntelEntry =
  | {
      readonly kind: 'full';
      readonly commandType: CommandType;
      readonly count: number;
    }
  | {
      readonly kind: 'type_only';
      readonly commandType: CommandType;
    }
  | {
      readonly kind: 'hidden';
    };

export type EnemySkillIntelEntry =
  | {
      readonly revealed: true;
      readonly skill: Skill;
    }
  | {
      readonly revealed: false;
    };

export interface EnemyIntelView {
  readonly slots: readonly (CommandType | null)[];
  readonly poolEntries: readonly EnemyPoolIntelEntry[];
  readonly skills: readonly EnemySkillIntelEntry[];
  readonly revealedStats: Readonly<Record<EnemyStatKey, boolean>>;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

function pickAffordableCommands(
  pool: readonly CommandType[],
  neededCount: number,
  maxEp: number,
  config: BattleConfig,
): CommandType[] | null {
  if (neededCount === 0) {
    return [];
  }
  if (pool.length < neededCount) {
    return null;
  }

  // 先嘗試隨機順序挑選，若超過 EP 上限再以低 EP 優先補位
  const picked: CommandType[] = [];
  let remainingEp = maxEp;
  const leftover: CommandType[] = [];

  for (const cmd of pool) {
    const cost = config.ep.commandCost[cmd];
    if (picked.length < neededCount && cost <= remainingEp) {
      picked.push(cmd);
      remainingEp -= cost;
    } else {
      leftover.push(cmd);
    }
  }

  if (picked.length === neededCount) {
    return picked;
  }

  // 若隨機順序因先選了高 EP 指令導致不足，改依 EP 由低到高重選
  const sortedByCost = [...pool].sort(
    (a, b) => config.ep.commandCost[a] - config.ep.commandCost[b],
  );
  const cheapPicked = sortedByCost.slice(0, neededCount);
  const cheapEp = cheapPicked.reduce((sum, cmd) => sum + config.ep.commandCost[cmd], 0);
  if (cheapEp <= maxEp) {
    return shuffleArray(cheapPicked);
  }
  return null;
}

function removeSequenceFromPool(
  pool: readonly CommandType[],
  sequence: readonly CommandType[],
): CommandType[] | null {
  const remaining = [...pool];
  for (const cmd of sequence) {
    const idx = remaining.indexOf(cmd);
    if (idx === -1) {
      return null;
    }
    remaining.splice(idx, 1);
  }
  return remaining;
}

/**
 * 在交鋒開始前為敵方預先產生本回合的指令序列與招式配置，並產生本回合情資揭露順序。
 */
export function generateEnemyStrategyPlan(
  enemyFighter: FighterBattleState,
  config: BattleConfig,
): EnemyRoundPlan {
  const requiredSlots = config.requiredCommandSlots;
  const availableMp = enemyFighter.mp.available;
  const availableEp = enemyFighter.ep.available;

  const fullPool: CommandType[] = [];
  for (const cmd of COMMAND_TYPES) {
    for (let i = 0; i < config.commandPool[cmd]; i += 1) {
      fullPool.push(cmd);
    }
  }
  const shuffledPool = shuffleArray(fullPool);

  let commands: CommandType[] = [];
  let skillPlacements: SkillPlacementInput[] = [];

  // 嘗試配置一組可負擔的招式
  const shuffledSkills = shuffleArray(config.skills);
  for (const skill of shuffledSkills) {
    if (skill.sequence.length === 0 || skill.sequence.length > requiredSlots) {
      continue;
    }
    if (skill.mpCost > availableMp) {
      continue;
    }
    const skillEp =
      skill.sequence.reduce((sum, cmd) => sum + config.ep.commandCost[cmd], 0) +
      (skill.epCost ?? 0);
    if (skillEp > availableEp) {
      continue;
    }

    const remainingPool = removeSequenceFromPool(shuffledPool, skill.sequence);
    if (!remainingPool) {
      continue;
    }

    const fillerCommands = pickAffordableCommands(
      remainingPool,
      requiredSlots - skill.sequence.length,
      availableEp - skillEp,
      config,
    );
    if (!fillerCommands) {
      continue;
    }

    const maxStartSlot = requiredSlots - skill.sequence.length;
    const startSlot = Math.floor(Math.random() * (maxStartSlot + 1));
    commands = [
      ...fillerCommands.slice(0, startSlot),
      ...skill.sequence,
      ...fillerCommands.slice(startSlot),
    ];
    skillPlacements = [{ skillId: skill.id, startSlot }];
    break;
  }

  // 若無法搭配招式，單純以指令填滿
  if (commands.length !== requiredSlots) {
    const fallback = pickAffordableCommands(shuffledPool, requiredSlots, availableEp, config);
    commands = fallback ?? shuffledPool.slice(0, requiredSlots);
    skillPlacements = [];
  }

  const slotIndices = Array.from({ length: requiredSlots }, (_, idx) => idx);
  const skillIndices = Array.from({ length: config.skills.length }, (_, idx) => idx);

  return {
    planInput: {
      commands,
      skillPlacements,
    },
    slotRevealOrder: shuffleArray(slotIndices),
    poolRevealOrder: shuffleArray(COMMAND_TYPES),
    skillRevealOrder: shuffleArray(skillIndices),
    statRevealOrder: shuffleArray(REVEALABLE_STAT_KEYS),
  };
}

/**
 * 依據我方的「猜招能力（0–10，對應 0%–100%）」計算本回合可看到的敵方部分資訊。
 */
export function buildEnemyIntelView(
  enemyPlan: EnemyRoundPlan,
  insight: number,
  config: BattleConfig,
  mindEyeActive = false,
): EnemyIntelView {
  const clampedInsight = Math.min(10, Math.max(0, Math.round(insight)));
  const revealRatio = clampedInsight / 10;
  const totalSlots = enemyPlan.planInput.commands.length;

  // 1. 指令選擇：依猜招能力比例（0%–100%）揭露對應數量的槽位；心眼狀態下看清全部行動
  const revealedSlotCount = mindEyeActive
    ? totalSlots
    : Math.min(totalSlots, Math.round(totalSlots * revealRatio));
  const revealedSlotSet = new Set(enemyPlan.slotRevealOrder.slice(0, revealedSlotCount));
  const slots = enemyPlan.planInput.commands.map((cmd, idx) =>
    mindEyeActive || revealedSlotSet.has(idx) ? cmd : null,
  );

  // 2. 擁有的指令：依揭露比例分為「完整（指令+數量）」、「僅知指令」、「完全未知」
  const knownTypeCount = Math.min(
    COMMAND_TYPES.length,
    Math.round(COMMAND_TYPES.length * revealRatio),
  );
  const fullPoolCount = Math.min(
    COMMAND_TYPES.length,
    Math.floor(COMMAND_TYPES.length * revealRatio),
  );
  const partialPoolCount = Math.max(0, knownTypeCount - fullPoolCount);
  const poolEntries: EnemyPoolIntelEntry[] = enemyPlan.poolRevealOrder.map((cmd, idx) => {
    if (idx < fullPoolCount) {
      return {
        kind: 'full',
        commandType: cmd,
        count: config.commandPool[cmd],
      };
    }
    if (idx < fullPoolCount + partialPoolCount) {
      return {
        kind: 'type_only',
        commandType: cmd,
      };
    }
    return { kind: 'hidden' };
  });

  // 3. 擁有招式：依猜招能力比例（10%–100%）揭露部分招式與其組成
  const revealedSkillCount = Math.min(
    config.skills.length,
    Math.round(config.skills.length * revealRatio),
  );
  const revealedSkillIndices = new Set(enemyPlan.skillRevealOrder.slice(0, revealedSkillCount));
  const skills: EnemySkillIntelEntry[] = config.skills.map((skill, idx) =>
    revealedSkillIndices.has(idx) ? { revealed: true, skill } : { revealed: false },
  );

  // 4. 基本數值：HP 固定顯示，其餘（RP / MP / EP）依猜招能力比例揭露
  const revealedStatCount = Math.min(
    REVEALABLE_STAT_KEYS.length,
    Math.round(REVEALABLE_STAT_KEYS.length * revealRatio),
  );
  const revealedStatSet = new Set(enemyPlan.statRevealOrder.slice(0, revealedStatCount));
  const revealedStats: Record<EnemyStatKey, boolean> = {
    hp: true,
    rp: revealedStatSet.has('rp'),
    mp: revealedStatSet.has('mp'),
    ep: revealedStatSet.has('ep'),
  };

  return {
    slots,
    poolEntries,
    skills,
    revealedStats,
  };
}
