import { DEFAULT_BATTLE_CONFIG } from '../../config/battle-config.ts';
import type { BattleConfig } from '../types/battle-config.ts';
import type {
  BattleEvent,
  FighterResourceSnapshot,
  FighterStepEventData,
  SkillEvaluationRecord,
} from '../types/battle-event.ts';
import type { BattlePlan } from '../types/battle-plan.ts';
import type { BattleResult, BattleState, FighterBattleState } from '../types/battle-state.ts';
import { type Character, PLAYER_SIDES, type PlayerSide } from '../types/character.ts';
import type { ResourceReservation } from '../types/resource.ts';
import { resolveBattleOutcome } from './battle-outcome-resolver.ts';
import { resolveCommandClash } from './command-resolver.ts';
import { validateExistingBattlePlan } from './plan-validator.ts';
import {
  consumeReservation,
  createResourceBalance,
  recoverResource,
  releaseAllPendingReservations,
} from './resource-manager.ts';
import { cancelPendingSkillsOnBattleEnd, updateSkillProgressOnSlot } from './skill-resolver.ts';

function extractBonusDamageFromEvaluations(evaluations: readonly SkillEvaluationRecord[]): number {
  let total = 0;
  for (const evaluation of evaluations) {
    if (!evaluation.triggered) {
      continue;
    }
    for (const effect of evaluation.appliedEffects) {
      if (effect.type === 'bonus_damage' && effect.amount > 0) {
        total += effect.amount;
      }
    }
  }
  return total;
}

function applyIncomingBonusDamage(
  settled: {
    readonly updatedFighter: FighterBattleState;
    readonly stepData: FighterStepEventData;
  },
  bonusDamage: number,
): {
  readonly updatedFighter: FighterBattleState;
  readonly stepData: FighterStepEventData;
} {
  if (bonusDamage <= 0) {
    return settled;
  }
  const nextHp = Math.max(0, settled.updatedFighter.hp - bonusDamage);
  return {
    updatedFighter: {
      ...settled.updatedFighter,
      hp: nextHp,
    },
    stepData: {
      ...settled.stepData,
      hpDelta: nextHp - settled.stepData.before.hp,
      after: {
        ...settled.stepData.after,
        hp: nextHp,
      },
    },
  };
}

function cloneCharacter(character: Character): Character {
  return {
    id: character.id,
    name: character.name,
    stats: {
      hp: character.stats.hp,
      mp: character.stats.mp,
      ep: character.stats.ep,
      rp: character.stats.rp,
      ...(character.stats.initialHp !== undefined ? { initialHp: character.stats.initialHp } : {}),
      ...(character.stats.initialMp !== undefined ? { initialMp: character.stats.initialMp } : {}),
      ...(character.stats.initialEp !== undefined ? { initialEp: character.stats.initialEp } : {}),
      ...(character.stats.initialRp !== undefined ? { initialRp: character.stats.initialRp } : {}),
      generalAtk: character.stats.generalAtk,
      elementalAtk: { ...character.stats.elementalAtk },
      ...(character.stats.insight !== undefined ? { insight: character.stats.insight } : {}),
      ...(character.stats.critRate !== undefined ? { critRate: character.stats.critRate } : {}),
    },
  };
}

function clampInitialResource(initialValue: number | undefined, maxValue: number): number {
  const safeMax = Math.max(0, maxValue);
  if (initialValue === undefined) {
    return safeMax;
  }
  return Math.min(safeMax, Math.max(0, initialValue));
}

function createInitialFighterState(side: PlayerSide, character: Character): FighterBattleState {
  const cloned = cloneCharacter(character);
  return {
    side,
    character: cloned,
    hp: clampInitialResource(cloned.stats.initialHp, cloned.stats.hp),
    rp: clampInitialResource(cloned.stats.initialRp, cloned.stats.rp),
    mp: createResourceBalance(clampInitialResource(cloned.stats.initialMp, cloned.stats.mp), 0),
    ep: createResourceBalance(clampInitialResource(cloned.stats.initialEp, cloned.stats.ep), 0),
    plan: null,
    mindEyeActive: false,
  };
}

function captureSnapshot(fighter: FighterBattleState): FighterResourceSnapshot {
  return {
    hp: fighter.hp,
    rp: fighter.rp,
    mp: fighter.mp,
    ep: fighter.ep,
  };
}

/**
 * 建立一場新戰鬥（初始處於第一回合的謀略階段）。
 * 不直接修改外部傳入的角色物件。
 */
export function createBattleState(
  characters: Readonly<Record<PlayerSide, Character>>,
  config: BattleConfig = DEFAULT_BATTLE_CONFIG,
): BattleState {
  return {
    roundNumber: 1,
    phase: 'strategy',
    config,
    currentSlotIndex: 0,
    totalSlots: config.requiredCommandSlots,
    fighters: {
      playerA: createInitialFighterState('playerA', characters.playerA),
      playerB: createInitialFighterState('playerB', characters.playerB),
    },
    events: [],
    outcome: { status: 'in_progress' },
  };
}

/**
 * 提交雙方謀略階段的計畫並鎖定 MP／EP 預留，進入交鋒階段。
 */
export function startClashPhase(
  state: BattleState,
  plans: Readonly<Record<PlayerSide, BattlePlan>>,
): BattleState {
  if (state.phase !== 'strategy') {
    throw new Error(`Cannot start clash phase when current phase is ${state.phase}`);
  }
  if (state.outcome.status !== 'in_progress') {
    throw new Error(`Cannot start clash phase when outcome is ${state.outcome.status}`);
  }

  for (const side of PLAYER_SIDES) {
    const fighter = state.fighters[side];
    const plan = plans[side];
    const validationErrors = validateExistingBattlePlan(plan, fighter, state.config);
    if (!plan.isValid || validationErrors.length > 0) {
      const reasons = [
        ...plan.validationErrors.map((e) => e.message),
        ...validationErrors.map((e) => e.message),
      ];
      throw new Error(`Invalid battle plan for ${side}: ${reasons.join('; ')}`);
    }
  }

  const applyPlanToFighter = (
    fighter: FighterBattleState,
    plan: BattlePlan,
  ): FighterBattleState => ({
    ...fighter,
    mp: createResourceBalance(fighter.mp.current, plan.totalReservedMp),
    ep: createResourceBalance(fighter.ep.current, plan.totalReservedEp),
    plan,
    mindEyeActive: false,
  });

  return {
    ...state,
    phase: 'clash',
    currentSlotIndex: 0,
    totalSlots: state.config.requiredCommandSlots,
    fighters: {
      playerA: applyPlanToFighter(state.fighters.playerA, plans.playerA),
      playerB: applyPlanToFighter(state.fighters.playerB, plans.playerB),
    },
  };
}

function releaseRemainingResourcesForFighter(fighter: FighterBattleState): {
  readonly fighter: FighterBattleState;
  readonly releasedReservations: readonly ResourceReservation[];
} {
  if (!fighter.plan) {
    return { fighter, releasedReservations: [] };
  }

  const epRelease = releaseAllPendingReservations(
    fighter.ep,
    fighter.plan.resourceReservations,
    'EP',
  );
  const mpRelease = releaseAllPendingReservations(fighter.mp, epRelease.reservations, 'MP');
  const cancelledPlan = cancelPendingSkillsOnBattleEnd({
    ...fighter.plan,
    resourceReservations: mpRelease.reservations,
  });

  return {
    fighter: {
      ...fighter,
      ep: epRelease.balance,
      mp: mpRelease.balance,
      plan: cancelledPlan,
    },
    releasedReservations: [...epRelease.releasedReservations, ...mpRelease.releasedReservations],
  };
}

/**
 * 依規格第十一節的固定順序執行下一個指令槽位的交鋒結算，回傳新的 BattleResult。
 */
export function resolveNextCommand(
  state: BattleState,
  rng: () => number = Math.random,
): BattleResult {
  if (state.phase !== 'clash') {
    throw new Error(`Cannot resolve command when current phase is ${state.phase}`);
  }
  if (state.outcome.status !== 'in_progress') {
    throw new Error(`Cannot resolve command when battle outcome is ${state.outcome.status}`);
  }

  const slotIndex = state.currentSlotIndex;
  const fighterA = state.fighters.playerA;
  const fighterB = state.fighters.playerB;

  if (!fighterA.plan || !fighterB.plan) {
    throw new Error('Both fighters must have committed plans in clash phase');
  }

  // 1. 取得雙方目前位置的指令
  const plannedA = fighterA.plan.commands[slotIndex];
  const plannedB = fighterB.plan.commands[slotIndex];
  if (!plannedA || !plannedB) {
    throw new Error(`Missing planned command at slotIndex ${slotIndex}`);
  }

  // 2. 建立本次指令結算開始時的狀態快照（明確鎖定 rpAtStepStart）
  const beforeA = captureSnapshot(fighterA);
  const beforeB = captureSnapshot(fighterB);

  // 3-7. 取得雙方指令類型、判定互動組合、計算攻擊成功、HP 傷害與基於開始時 RP 的 1.5 倍倍率
  const clashResolution = resolveCommandClash(
    {
      side: 'playerA',
      character: fighterA.character,
      commandType: plannedA.commandType,
      rpAtStepStart: beforeA.rp,
    },
    {
      side: 'playerB',
      character: fighterB.character,
      commandType: plannedB.commandType,
      rpAtStepStart: beforeB.rp,
    },
    state.config,
    rng,
  );

  const settleSingleSide = (
    fighter: FighterBattleState,
    before: FighterResourceSnapshot,
    sideResolution: (typeof clashResolution.sides)[PlayerSide],
    plannedCommand: typeof plannedA,
  ): {
    readonly updatedFighter: FighterBattleState;
    readonly stepData: FighterStepEventData;
  } => {
    const activePlan = fighter.plan!;

    // 8. 更新 HP（最小歸零）
    const nextHp = Math.max(0, before.hp - sideResolution.damageTaken.finalDamage);

    // 9. 更新 RP（於傷害倍率判定完成後才更新，避免影響同次指令倍率）
    const nextRp = Math.max(0, before.rp + sideResolution.rpChange);

    // 10. 更新 EP：先實際扣除預留的指令消耗，再依結算順序加上回復量
    const epConsume = consumeReservation(
      fighter.ep,
      activePlan.resourceReservations,
      plannedCommand.epReservationId,
      'EP',
    );
    const epAfterRecovery = recoverResource(epConsume.balance, sideResolution.epRecovery);

    const planAfterEp: BattlePlan = {
      ...activePlan,
      resourceReservations: epConsume.reservations,
    };

    // 11-14. 更新招式區間進度；若為招式最後指令則立即判定並扣除/釋放預留 MP（與招式 EP）
    const tookHpDamage = sideResolution.damageTaken.finalDamage > 0;
    const skillUpdate = updateSkillProgressOnSlot(
      planAfterEp,
      fighter.mp,
      slotIndex,
      sideResolution.commandSucceeded,
      tookHpDamage,
      state.config,
      fighter.character,
      epAfterRecovery,
    );

    let finalHp = nextHp;
    let finalRp = nextRp;
    let finalMp = skillUpdate.mpBalance;
    let finalEp = skillUpdate.epBalance ?? epAfterRecovery;
    let nextMindEyeActive = fighter.mindEyeActive ?? false;

    for (const evaluation of skillUpdate.evaluations) {
      if (!evaluation.triggered) {
        continue;
      }
      for (const effect of evaluation.appliedEffects) {
        switch (effect.type) {
          case 'restore_hp':
            finalHp = Math.min(fighter.character.stats.hp, finalHp + effect.amount);
            break;
          case 'restore_rp':
            finalRp = Math.min(fighter.character.stats.rp, finalRp + effect.amount);
            break;
          case 'restore_mp': {
            const recovered = recoverResource(finalMp, effect.amount);
            finalMp = createResourceBalance(
              Math.min(fighter.character.stats.mp, recovered.current),
              recovered.reserved,
            );
            break;
          }
          case 'restore_ep': {
            const recovered = recoverResource(finalEp, effect.amount);
            finalEp = createResourceBalance(
              Math.min(fighter.character.stats.ep, recovered.current),
              recovered.reserved,
            );
            break;
          }
          case 'grant_mind_eye':
            nextMindEyeActive = true;
            break;
          default:
            break;
        }
      }
    }

    const updatedFighter: FighterBattleState = {
      ...fighter,
      hp: finalHp,
      rp: finalRp,
      ep: finalEp,
      mp: finalMp,
      plan: skillUpdate.plan,
      mindEyeActive: nextMindEyeActive,
    };

    const after = captureSnapshot(updatedFighter);

    const stepData: FighterStepEventData = {
      commandType: plannedCommand.commandType,
      commandSucceeded: sideResolution.commandSucceeded,
      attackSucceeded: sideResolution.attackSucceeded,
      damageTaken: sideResolution.damageTaken,
      hpDelta: after.hp - before.hp,
      rpDelta: after.rp - before.rp,
      epConsumed: epConsume.consumedAmount + skillUpdate.epConsumed,
      epRecovered: sideResolution.epRecovery,
      epDelta: after.ep.current - before.ep.current,
      mpConsumed: skillUpdate.mpConsumed,
      mpReleased: skillUpdate.mpReleased,
      mpDelta: after.mp.current - before.mp.current,
      triggeredSkill: skillUpdate.evaluations.some((item) => item.triggered),
      skillEvaluations: skillUpdate.evaluations,
      before,
      after,
    };

    return { updatedFighter, stepData };
  };

  const settledA = settleSingleSide(fighterA, beforeA, clashResolution.sides.playerA, plannedA);
  const settledB = settleSingleSide(fighterB, beforeB, clashResolution.sides.playerB, plannedB);

  // 15. 套用成功觸發招式的額外傷害效果
  const bonusDamageToB = extractBonusDamageFromEvaluations(settledA.stepData.skillEvaluations);
  const bonusDamageToA = extractBonusDamageFromEvaluations(settledB.stepData.skillEvaluations);
  const withBonusA = applyIncomingBonusDamage(settledA, bonusDamageToA);
  const withBonusB = applyIncomingBonusDamage(settledB, bonusDamageToB);

  // 16. 判斷戰鬥是否結束
  const outcomeAfterStep = resolveBattleOutcome(
    withBonusA.updatedFighter.hp,
    withBonusB.updatedFighter.hp,
  );

  let finalFighterA = withBonusA.updatedFighter;
  let finalFighterB = withBonusB.updatedFighter;
  let finalStepDataA = withBonusA.stepData;
  let finalStepDataB = withBonusB.stepData;
  let releasedOnEndA: readonly ResourceReservation[] = [];
  let releasedOnEndB: readonly ResourceReservation[] = [];
  let nextPhase: BattleState['phase'] = 'clash';
  let nextRoundNumber = state.roundNumber;
  let nextSlotIndex = slotIndex + 1;

  if (outcomeAfterStep.status !== 'in_progress') {
    // 若任一方（或雙方同時）HP 歸零，停止後續指令結算並釋放所有尚未執行的 MP / EP 預留
    const releaseA = releaseRemainingResourcesForFighter(finalFighterA);
    const releaseB = releaseRemainingResourcesForFighter(finalFighterB);
    finalFighterA = releaseA.fighter;
    finalFighterB = releaseB.fighter;
    releasedOnEndA = releaseA.releasedReservations;
    releasedOnEndB = releaseB.releasedReservations;

    finalStepDataA = {
      ...finalStepDataA,
      after: captureSnapshot(finalFighterA),
    };
    finalStepDataB = {
      ...finalStepDataB,
      after: captureSnapshot(finalFighterB),
    };
    nextPhase = 'finished';
  } else if (nextSlotIndex >= state.totalSlots) {
    // 本回合所有指令結算完畢且雙方 HP 仍 > 0：進入下一回合謀略階段（保留當前 HP/MP/EP/RP）
    const releaseA = releaseRemainingResourcesForFighter(finalFighterA);
    const releaseB = releaseRemainingResourcesForFighter(finalFighterB);
    finalFighterA = { ...releaseA.fighter, plan: null };
    finalFighterB = { ...releaseB.fighter, plan: null };
    releasedOnEndA = releaseA.releasedReservations;
    releasedOnEndB = releaseB.releasedReservations;

    nextPhase = 'strategy';
    nextRoundNumber = state.roundNumber + 1;
    nextSlotIndex = 0;
  }

  // 15. 記錄本次指令的完整結構化事件
  const event: BattleEvent = {
    roundNumber: state.roundNumber,
    stepIndex: state.events.length,
    slotIndex,
    interactionType: clashResolution.interactionType,
    attributeMatchupForPlayerA: clashResolution.attributeMatchupForPlayerA,
    fighters: {
      playerA: finalStepDataA,
      playerB: finalStepDataB,
    },
    releasedReservationsOnBattleEnd: {
      playerA: releasedOnEndA,
      playerB: releasedOnEndB,
    },
    outcomeAfterStep,
  };

  const nextEvents = [...state.events, event];
  const nextState: BattleState = {
    ...state,
    roundNumber: nextRoundNumber,
    phase: nextPhase,
    currentSlotIndex: nextSlotIndex,
    fighters: {
      playerA: finalFighterA,
      playerB: finalFighterB,
    },
    events: nextEvents,
    outcome: outcomeAfterStep,
  };

  // 17. 回傳新狀態與結果
  return {
    state: nextState,
    lastEvent: event,
    events: nextEvents,
    outcome: outcomeAfterStep,
    isFinished: nextPhase === 'finished',
  };
}

/**
 * 連續執行交鋒階段剩餘所有指令，直到戰鬥結束（HP 歸零）或本回合全數指令結算完畢。
 */
export function resolveAllCommands(state: BattleState): BattleResult {
  if (state.phase !== 'clash') {
    throw new Error(`Cannot resolve all commands when current phase is ${state.phase}`);
  }

  let currentState = state;
  let lastResult: BattleResult | null = null;

  while (currentState.phase === 'clash') {
    lastResult = resolveNextCommand(currentState);
    currentState = lastResult.state;
  }

  if (!lastResult) {
    return {
      state: currentState,
      lastEvent: currentState.events[currentState.events.length - 1] ?? null,
      events: currentState.events,
      outcome: currentState.outcome,
      isFinished: currentState.phase === 'finished',
    };
  }

  return lastResult;
}
