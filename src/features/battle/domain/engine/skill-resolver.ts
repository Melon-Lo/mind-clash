import type { BattleConfig } from '../types/battle-config.ts';
import type { SkillEvaluationRecord, SkillFailureReason } from '../types/battle-event.ts';
import type { BattlePlan, PlanValidationError, SkillReservation } from '../types/battle-plan.ts';
import type { Character } from '../types/character.ts';
import type { CommandType } from '../types/command.ts';
import type { ResourceBalance, ResourceReservation } from '../types/resource.ts';
import type { Skill, SkillEffectConfig } from '../types/skill.ts';
import { consumeReservation, releaseReservation } from './resource-manager.ts';

export interface SkillPlacementInput {
  readonly skillId: string;
  readonly startSlot: number;
}

export interface ValidatedSkillPlacement {
  readonly skill: Skill;
  readonly startSlot: number;
  readonly endSlot: number;
}

export interface SkillPlacementValidationResult {
  readonly placements: readonly ValidatedSkillPlacement[];
  readonly errors: readonly PlanValidationError[];
  readonly totalMpCost: number;
}

export interface SkillSlotUpdateResult {
  readonly plan: BattlePlan;
  readonly mpBalance: ResourceBalance;
  readonly mpConsumed: number;
  readonly mpReleased: number;
  readonly epBalance?: ResourceBalance;
  readonly epConsumed: number;
  readonly epReleased: number;
  readonly evaluations: readonly SkillEvaluationRecord[];
}

export function findSkillById(skillId: string, config: BattleConfig): Skill | undefined {
  return config.skills.find((skill) => skill.id === skillId);
}

/**
 * 掃描已排列的指令序列，列出所有符合招式連續組合的候選區間。
 */
export function findCandidateSkillPlacements(
  commands: readonly CommandType[],
  config: BattleConfig,
): readonly ValidatedSkillPlacement[] {
  const candidates: ValidatedSkillPlacement[] = [];

  for (const skill of config.skills) {
    const seqLen = skill.sequence.length;
    if (seqLen === 0 || seqLen > commands.length) {
      continue;
    }
    for (let startSlot = 0; startSlot <= commands.length - seqLen; startSlot += 1) {
      const matches = skill.sequence.every((cmd, offset) => commands[startSlot + offset] === cmd);
      if (matches) {
        candidates.push({
          skill,
          startSlot,
          endSlot: startSlot + seqLen - 1,
        });
      }
    }
  }

  return candidates;
}

/**
 * 驗證謀略階段的招式配置：
 * 1. 招式必須存在於設定中。
 * 2. 招式組合必須為連續指令區間且指令種類完全吻合。
 * 3. 一個指令槽位只能參與一個招式（不可重疊）。
 * 4. 所有配置招式所需預留的 MP 總和不可超過目前可用 MP。
 */
export function validateSkillPlacements(
  commands: readonly CommandType[],
  skillPlacements: readonly SkillPlacementInput[],
  availableMp: number,
  config: BattleConfig,
): SkillPlacementValidationResult {
  const errors: PlanValidationError[] = [];
  const validated: ValidatedSkillPlacement[] = [];
  const usedSlots = new Set<number>();
  let totalMpCost = 0;

  for (const input of skillPlacements) {
    const skill = findSkillById(input.skillId, config);
    if (!skill) {
      errors.push({
        code: 'UNKNOWN_SKILL',
        message: `未知的招式識別碼：${input.skillId}`,
      });
      continue;
    }

    const endSlot = input.startSlot + skill.sequence.length - 1;
    if (
      !Number.isInteger(input.startSlot) ||
      input.startSlot < 0 ||
      endSlot >= commands.length ||
      skill.sequence.length === 0
    ) {
      errors.push({
        code: 'INVALID_SKILL_RANGE',
        message: `招式「${skill.name}」配置區間（第 ${input.startSlot + 1}–${endSlot + 1} 格）超出指令序列範圍`,
      });
      continue;
    }

    const matchesSequence = skill.sequence.every(
      (expectedCmd, offset) => commands[input.startSlot + offset] === expectedCmd,
    );
    if (!matchesSequence) {
      errors.push({
        code: 'SKILL_SEQUENCE_MISMATCH',
        message: `第 ${input.startSlot + 1}–${endSlot + 1} 格的指令不符合招式「${skill.name}」（${skill.sequence.join(' + ')}）`,
      });
      continue;
    }

    let hasOverlap = false;
    for (let slot = input.startSlot; slot <= endSlot; slot += 1) {
      if (usedSlots.has(slot)) {
        hasOverlap = true;
      }
      usedSlots.add(slot);
    }
    if (hasOverlap) {
      errors.push({
        code: 'DUPLICATE_COMMAND_SKILL_USAGE',
        message: `第 ${input.startSlot + 1}–${endSlot + 1} 格的招式「${skill.name}」與其他招式重疊`,
      });
      continue;
    }

    totalMpCost += skill.mpCost;
    validated.push({
      skill,
      startSlot: input.startSlot,
      endSlot,
    });
  }

  if (totalMpCost > availableMp) {
    errors.push({
      code: 'INSUFFICIENT_MP',
      message: `招式總預留 MP（${totalMpCost}）超過目前可用 MP（${availableMp}）`,
    });
  }

  return {
    placements: validated,
    errors,
    totalMpCost,
  };
}

/**
 * 評估招式是否滿足全部成功條件：
 * 1. 招式區間內所有指令皆已結算。
 * 2. 至少一個組成指令成功。
 * 3. 整個招式區間內沒有受到 HP 傷害（RP 減少不算 HP 傷害）。
 */
export function evaluateSkillSuccess(reservation: SkillReservation): {
  readonly succeeded: boolean;
  readonly failureReasons: readonly SkillFailureReason[];
} {
  const expectedSlots = reservation.endSlot - reservation.startSlot + 1;
  const allSlotsResolved = reservation.resolvedSlotCount >= expectedSlots;
  const failureReasons: SkillFailureReason[] = [];

  if (!reservation.hasAnySucceededCommand) {
    failureReasons.push('no_succeeded_command');
  }
  if (reservation.tookHpDamageInRange) {
    failureReasons.push('took_hp_damage');
  }

  return {
    succeeded: allSlotsResolved && failureReasons.length === 0,
    failureReasons,
  };
}

/**
 * 取得招式成功後應套用的效果設定清單，交由戰鬥引擎於結算階段執行。
 * 若提供 caster，會將帶有 bonusAttributes 的傷害效果解析為含屬性攻擊力加成的最終數值。
 */
export function resolveSkillEffects(
  skill: Skill | undefined,
  caster?: Character,
): readonly SkillEffectConfig[] {
  if (!skill) {
    return [];
  }
  return skill.effects.map((effect) => {
    if (effect.type === 'bonus_damage' && effect.bonusAttributes && caster) {
      const elementalBonus = effect.bonusAttributes.reduce(
        (sum, attr) => sum + caster.stats.elementalAtk[attr],
        0,
      );
      return {
        ...effect,
        amount: effect.amount + elementalBonus,
      };
    }
    return effect;
  });
}

/**
 * 在單一指令位置結算後，更新涵蓋該位置的招式進度；
 * 若該位置恰好為招式最後一個組成指令，立即判定成敗並扣除或釋放預留 MP（與招式 EP）。
 */
export function updateSkillProgressOnSlot(
  plan: BattlePlan,
  mpBalance: ResourceBalance,
  slotIndex: number,
  commandSucceeded: boolean,
  tookHpDamage: boolean,
  config: BattleConfig,
  caster?: Character,
  epBalance?: ResourceBalance,
): SkillSlotUpdateResult {
  let nextMpBalance = mpBalance;
  let nextEpBalance = epBalance;
  let nextResourceReservations: readonly ResourceReservation[] = plan.resourceReservations;
  let mpConsumed = 0;
  let mpReleased = 0;
  let epConsumed = 0;
  let epReleased = 0;
  const evaluations: SkillEvaluationRecord[] = [];

  const nextSkillReservations = plan.skillReservations.map((reservation) => {
    if (
      slotIndex < reservation.startSlot ||
      slotIndex > reservation.endSlot ||
      reservation.status === 'succeeded' ||
      reservation.status === 'failed' ||
      reservation.status === 'cancelled'
    ) {
      return reservation;
    }

    const updatedProgress: SkillReservation = {
      ...reservation,
      status: 'in_progress',
      resolvedSlotCount: reservation.resolvedSlotCount + 1,
      hasAnySucceededCommand: reservation.hasAnySucceededCommand || commandSucceeded,
      tookHpDamageInRange: reservation.tookHpDamageInRange || tookHpDamage,
    };

    if (slotIndex !== reservation.endSlot) {
      return updatedProgress;
    }

    const skill = findSkillById(reservation.skillId, config);
    const skillName = skill?.name ?? reservation.skillId;
    const { succeeded, failureReasons } = evaluateSkillSuccess(updatedProgress);

    if (succeeded) {
      const consumeResult = consumeReservation(
        nextMpBalance,
        nextResourceReservations,
        reservation.mpReservationId,
        'MP',
      );
      nextMpBalance = consumeResult.balance;
      nextResourceReservations = consumeResult.reservations;
      mpConsumed += consumeResult.consumedAmount;

      if (nextEpBalance && reservation.epReservationId) {
        const epConsumeResult = consumeReservation(
          nextEpBalance,
          nextResourceReservations,
          reservation.epReservationId,
          'EP',
        );
        nextEpBalance = epConsumeResult.balance;
        nextResourceReservations = epConsumeResult.reservations;
        epConsumed += epConsumeResult.consumedAmount;
      }

      const appliedEffects = resolveSkillEffects(skill, caster);
      evaluations.push({
        reservationId: reservation.id,
        skillId: reservation.skillId,
        skillName,
        startSlot: reservation.startSlot,
        endSlot: reservation.endSlot,
        triggered: true,
        failureReasons: [],
        mpConsumed: consumeResult.consumedAmount,
        mpReleased: 0,
        appliedEffects,
      });

      return {
        ...updatedProgress,
        status: 'succeeded' as const,
      };
    }

    const releaseResult = releaseReservation(
      nextMpBalance,
      nextResourceReservations,
      reservation.mpReservationId,
      'MP',
    );
    nextMpBalance = releaseResult.balance;
    nextResourceReservations = releaseResult.reservations;
    mpReleased += releaseResult.releasedAmount;

    if (nextEpBalance && reservation.epReservationId) {
      const epReleaseResult = releaseReservation(
        nextEpBalance,
        nextResourceReservations,
        reservation.epReservationId,
        'EP',
      );
      nextEpBalance = epReleaseResult.balance;
      nextResourceReservations = epReleaseResult.reservations;
      epReleased += epReleaseResult.releasedAmount;
    }

    evaluations.push({
      reservationId: reservation.id,
      skillId: reservation.skillId,
      skillName,
      startSlot: reservation.startSlot,
      endSlot: reservation.endSlot,
      triggered: false,
      failureReasons,
      mpConsumed: 0,
      mpReleased: releaseResult.releasedAmount,
      appliedEffects: [],
    });

    return {
      ...updatedProgress,
      status: 'failed' as const,
    };
  });

  return {
    plan: {
      ...plan,
      skillReservations: nextSkillReservations,
      resourceReservations: nextResourceReservations,
    },
    mpBalance: nextMpBalance,
    mpConsumed,
    mpReleased,
    ...(nextEpBalance ? { epBalance: nextEpBalance } : {}),
    epConsumed,
    epReleased,
    evaluations,
  };
}

/**
 * 戰鬥提前結束時，將尚未完成結算的招式狀態標記為已取消（搭配資源管理釋放其預留 MP）。
 */
export function cancelPendingSkillsOnBattleEnd(plan: BattlePlan): BattlePlan {
  const nextSkillReservations = plan.skillReservations.map((reservation) =>
    reservation.status === 'reserved' || reservation.status === 'in_progress'
      ? { ...reservation, status: 'cancelled' as const }
      : reservation,
  );
  return {
    ...plan,
    skillReservations: nextSkillReservations,
  };
}
