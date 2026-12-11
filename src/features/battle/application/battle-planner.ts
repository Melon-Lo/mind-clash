import {
  buildBattlePlan,
  type BuildBattlePlanInput,
  validateCommandList,
  validateExistingBattlePlan,
} from '../domain/engine/plan-validator.ts';
import { createResourceBalance } from '../domain/engine/resource-manager.ts';
import {
  findCandidateSkillPlacements,
  type SkillPlacementInput,
  type ValidatedSkillPlacement,
  validateSkillPlacements,
} from '../domain/engine/skill-resolver.ts';
import type { BattleConfig } from '../domain/types/battle-config.ts';
import { COMMAND_TYPES, type CommandPool, type CommandType } from '../domain/types/command.ts';
import type { ResourceBalance } from '../domain/types/resource.ts';

export {
  buildBattlePlan,
  type BuildBattlePlanInput,
  findCandidateSkillPlacements,
  type SkillPlacementInput,
  validateCommandList,
  type ValidatedSkillPlacement,
  validateExistingBattlePlan,
};

export interface PlanResourcePreview {
  readonly mp: ResourceBalance;
  readonly ep: ResourceBalance;
}

/**
 * 計算目前謀略序列尚未使用的指令庫剩餘數量（負數代表超過指令庫上限）。
 */
export function getRemainingCommandPool(
  commands: readonly CommandType[],
  config: BattleConfig,
): CommandPool {
  const remaining: Record<CommandType, number> = {
    AW: config.commandPool.AW,
    AF: config.commandPool.AF,
    AE: config.commandPool.AE,
    D: config.commandPool.D,
    B: config.commandPool.B,
  };
  for (const cmd of commands) {
    remaining[cmd] -= 1;
  }
  return remaining;
}

/**
 * 即時計算謀略階段的「目前 / 已預留 / 剩餘可用」MP 與 EP（即使尚未排滿所有格數也能預覽）。
 */
export function previewPlanResources(
  commands: readonly CommandType[],
  skillPlacements: readonly SkillPlacementInput[],
  currentMp: number,
  currentEp: number,
  config: BattleConfig,
): PlanResourcePreview {
  let reservedEp = 0;
  for (const cmd of commands) {
    reservedEp += config.ep.commandCost[cmd];
  }

  const skillValidation = validateSkillPlacements(commands, skillPlacements, currentMp, config);
  const reservedMp = skillValidation.placements.reduce((sum, item) => sum + item.skill.mpCost, 0);

  return {
    mp: createResourceBalance(currentMp, reservedMp),
    ep: createResourceBalance(currentEp, reservedEp),
  };
}

/**
 * 依據目前設定的指令庫與固定格數，產生一組預設序列供測試介面快速填入。
 */
export function createDefaultCommandSequence(config: BattleConfig): readonly CommandType[] {
  const sequence: CommandType[] = [];
  const remaining: Record<CommandType, number> = { ...config.commandPool };

  while (sequence.length < config.requiredCommandSlots) {
    let picked: CommandType | null = null;
    for (const cmdType of COMMAND_TYPES) {
      if (remaining[cmdType] > 0) {
        picked = cmdType;
        remaining[cmdType] -= 1;
        break;
      }
    }
    if (!picked) {
      break;
    }
    sequence.push(picked);
  }

  return sequence;
}
