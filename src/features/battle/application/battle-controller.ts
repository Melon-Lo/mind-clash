import { DEFAULT_BATTLE_CONFIG } from '../config/battle-config.ts';
import {
  createBattleState,
  resolveAllCommands,
  resolveNextCommand,
  startClashPhase,
} from '../domain/engine/battle-engine.ts';
import { createResourceBalance } from '../domain/engine/resource-manager.ts';
import type { BattleConfig } from '../domain/types/battle-config.ts';
import type { BattlePlan, PlanValidationError } from '../domain/types/battle-plan.ts';
import type { BattleResult, BattleState } from '../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../domain/types/character.ts';
import type { CommandType } from '../domain/types/command.ts';
import { buildBattlePlan, type SkillPlacementInput } from './battle-planner.ts';

export interface PlayerStrategyInput {
  readonly commands: readonly CommandType[];
  readonly skillPlacements: readonly SkillPlacementInput[];
}

export type SubmitPlansResult =
  | {
      readonly ok: true;
      readonly state: BattleState;
      readonly plans: Readonly<Record<PlayerSide, BattlePlan>>;
    }
  | {
      readonly ok: false;
      readonly errors: Readonly<Record<PlayerSide, readonly PlanValidationError[]>>;
      readonly plans: Readonly<Record<PlayerSide, BattlePlan>>;
    };

/**
 * 初始化一場新戰鬥。
 */
export function initializeBattle(
  characters: Readonly<Record<PlayerSide, Character>>,
  config: BattleConfig = DEFAULT_BATTLE_CONFIG,
): BattleState {
  return createBattleState(characters, config);
}

/**
 * 於第一回合交鋒開始前更新指定角色的基礎數值（HP / MP / EP / RP / ATK）。
 */
export function updateCharacterInStrategy(
  state: BattleState,
  side: PlayerSide,
  updatedCharacter: Character,
): BattleState {
  if (state.phase !== 'strategy' || state.roundNumber !== 1) {
    throw new Error('Character base stats can only be edited during round 1 strategy phase');
  }

  const maxHp = Math.max(0, updatedCharacter.stats.hp);
  const maxMp = Math.max(0, updatedCharacter.stats.mp);
  const maxEp = Math.max(0, updatedCharacter.stats.ep);
  const maxRp = Math.max(0, updatedCharacter.stats.rp);

  const sanitizedStats = {
    hp: maxHp,
    mp: maxMp,
    ep: maxEp,
    rp: maxRp,
    ...(updatedCharacter.stats.initialHp !== undefined
      ? { initialHp: Math.min(maxHp, Math.max(0, updatedCharacter.stats.initialHp)) }
      : {}),
    ...(updatedCharacter.stats.initialMp !== undefined
      ? { initialMp: Math.min(maxMp, Math.max(0, updatedCharacter.stats.initialMp)) }
      : {}),
    ...(updatedCharacter.stats.initialEp !== undefined
      ? { initialEp: Math.min(maxEp, Math.max(0, updatedCharacter.stats.initialEp)) }
      : {}),
    ...(updatedCharacter.stats.initialRp !== undefined
      ? { initialRp: Math.min(maxRp, Math.max(0, updatedCharacter.stats.initialRp)) }
      : {}),
    generalAtk: Math.max(0, updatedCharacter.stats.generalAtk),
    elementalAtk: {
      water: Math.max(0, updatedCharacter.stats.elementalAtk.water),
      fire: Math.max(0, updatedCharacter.stats.elementalAtk.fire),
      earth: Math.max(0, updatedCharacter.stats.elementalAtk.earth),
    },
    ...(updatedCharacter.stats.insight !== undefined
      ? { insight: Math.min(10, Math.max(0, Math.floor(updatedCharacter.stats.insight))) }
      : {}),
    ...(updatedCharacter.stats.critRate !== undefined
      ? { critRate: Math.min(100, Math.max(0, updatedCharacter.stats.critRate)) }
      : {}),
  };

  const nextCharacter: Character = {
    id: updatedCharacter.id,
    name: updatedCharacter.name,
    stats: sanitizedStats,
  };

  return {
    ...state,
    fighters: {
      ...state.fighters,
      [side]: {
        ...state.fighters[side],
        character: nextCharacter,
        hp: sanitizedStats.initialHp ?? sanitizedStats.hp,
        rp: sanitizedStats.initialRp ?? sanitizedStats.rp,
        mp: createResourceBalance(sanitizedStats.initialMp ?? sanitizedStats.mp, 0),
        ep: createResourceBalance(sanitizedStats.initialEp ?? sanitizedStats.ep, 0),
      },
    },
  };
}

/**
 * 於謀略階段調整戰鬥設定（例如傷害、EP 消耗、RP 增減、招式 MP 等戰鬥參數）。
 */
export function updateBattleConfigInStrategy(
  state: BattleState,
  nextConfig: BattleConfig,
): BattleState {
  if (state.phase !== 'strategy') {
    throw new Error('Battle config can only be edited during strategy phase');
  }
  return {
    ...state,
    config: nextConfig,
    totalSlots: nextConfig.requiredCommandSlots,
  };
}

/**
 * 驗證並提交雙方謀略階段安排；若有任一方規劃無效（如超過指令庫、格數不足或預留資源超過可用資源），
 * 回傳錯誤資訊並阻止進入交鋒階段。
 */
export function submitBattlePlans(
  state: BattleState,
  inputs: Readonly<Record<PlayerSide, PlayerStrategyInput>>,
): SubmitPlansResult {
  if (state.phase !== 'strategy') {
    throw new Error(`Cannot submit plans when current phase is ${state.phase}`);
  }

  const planA = buildBattlePlan({
    commands: inputs.playerA.commands,
    skillPlacements: inputs.playerA.skillPlacements,
    availableMp: state.fighters.playerA.mp.available,
    availableEp: state.fighters.playerA.ep.available,
    config: state.config,
    reservationIdPrefix: `r${state.roundNumber}-a`,
  });

  const planB = buildBattlePlan({
    commands: inputs.playerB.commands,
    skillPlacements: inputs.playerB.skillPlacements,
    availableMp: state.fighters.playerB.mp.available,
    availableEp: state.fighters.playerB.ep.available,
    config: state.config,
    reservationIdPrefix: `r${state.roundNumber}-b`,
  });

  const plans: Readonly<Record<PlayerSide, BattlePlan>> = {
    playerA: planA,
    playerB: planB,
  };

  if (!planA.isValid || !planB.isValid) {
    return {
      ok: false,
      errors: {
        playerA: planA.validationErrors,
        playerB: planB.validationErrors,
      },
      plans,
    };
  }

  const nextState = startClashPhase(state, plans);
  return {
    ok: true,
    state: nextState,
    plans,
  };
}

/**
 * 交鋒階段單步結算下一個指令。
 */
export function stepClash(state: BattleState): BattleResult {
  return resolveNextCommand(state);
}

/**
 * 交鋒階段連續結算本回合所有剩餘指令。
 */
export function runClashToRoundEnd(state: BattleState): BattleResult {
  return resolveAllCommands(state);
}

/**
 * 重置並重新開始一場戰鬥測試。
 */
export function resetBattle(
  characters: Readonly<Record<PlayerSide, Character>>,
  config: BattleConfig = DEFAULT_BATTLE_CONFIG,
): BattleState {
  return createBattleState(characters, config);
}
