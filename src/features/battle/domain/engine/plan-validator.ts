import { type BattleConfig, MIN_REQUIRED_COMMAND_SLOTS } from '../types/battle-config.ts';
import type {
  BattlePlan,
  PlannedCommand,
  PlanValidationError,
  SkillReservation,
} from '../types/battle-plan.ts';
import type { FighterBattleState } from '../types/battle-state.ts';
import { COMMAND_TYPES, type CommandType } from '../types/command.ts';
import type { ResourceReservation } from '../types/resource.ts';
import {
  createResourceBalance,
  reserveResource,
  validateReservationIntegrity,
} from './resource-manager.ts';
import {
  findSkillById,
  type SkillPlacementInput,
  validateSkillPlacements,
} from './skill-resolver.ts';

export interface BuildBattlePlanInput {
  readonly commands: readonly CommandType[];
  readonly skillPlacements: readonly SkillPlacementInput[];
  readonly availableMp: number;
  readonly availableEp: number;
  readonly config: BattleConfig;
  readonly reservationIdPrefix?: string;
}

function countCommands(commands: readonly CommandType[]): Record<CommandType, number> {
  const counts: Record<CommandType, number> = {
    AW: 0,
    AF: 0,
    AE: 0,
    D: 0,
    B: 0,
  };
  for (const cmd of commands) {
    counts[cmd] += 1;
  }
  return counts;
}

/**
 * 檢查指令數量與指令庫上限（不含招式與資源額度）。
 */
export function validateCommandList(
  commands: readonly CommandType[],
  config: BattleConfig,
): readonly PlanValidationError[] {
  const errors: PlanValidationError[] = [];

  if (
    !Number.isInteger(config.requiredCommandSlots) ||
    config.requiredCommandSlots < MIN_REQUIRED_COMMAND_SLOTS
  ) {
    errors.push({
      code: 'INVALID_SLOT_COUNT',
      message: `設定的每回合指令格數必須大於等於 ${MIN_REQUIRED_COMMAND_SLOTS}，目前為 ${config.requiredCommandSlots}`,
    });
  }

  if (commands.length !== config.requiredCommandSlots) {
    errors.push({
      code: 'INVALID_SLOT_COUNT',
      message: `必須排滿 ${config.requiredCommandSlots} 格指令，目前已排入 ${commands.length} 格`,
    });
  }

  const counts = countCommands(commands);
  for (const cmdType of COMMAND_TYPES) {
    const allowed = config.commandPool[cmdType];
    if (counts[cmdType] > allowed) {
      errors.push({
        code: 'EXCEEDS_COMMAND_POOL',
        message: `指令 ${cmdType} 已使用 ${counts[cmdType]} 次，超過指令庫上限 ${allowed}`,
      });
    }
  }

  return errors;
}

/**
 * 依據謀略階段輸入建立完整的 BattlePlan，並完成指令庫、招式區間、MP 與 EP 預留驗證。
 */
export function buildBattlePlan(input: BuildBattlePlanInput): BattlePlan {
  const {
    commands,
    skillPlacements,
    availableMp,
    availableEp,
    config,
    reservationIdPrefix = 'plan',
  } = input;

  const errors: PlanValidationError[] = [...validateCommandList(commands, config)];

  const skillValidation = validateSkillPlacements(commands, skillPlacements, availableMp, config);
  errors.push(...skillValidation.errors);

  let epBalance = createResourceBalance(availableEp, 0);
  let mpBalance = createResourceBalance(availableMp, 0);
  let resourceReservations: readonly ResourceReservation[] = [];

  const slotToSkillIdMap = new Map<number, string>();
  const skillReservations: SkillReservation[] = [];

  let totalReservedEpRequired = 0;
  let epInsufficientRecorded = false;

  skillValidation.placements.forEach((placement, idx) => {
    const skillReservationId = `${reservationIdPrefix}-skill-${idx}-${placement.skill.id}-${placement.startSlot}`;
    const mpReservationId = `${reservationIdPrefix}-mp-${idx}-${placement.skill.id}-${placement.startSlot}`;
    const skillEpCost = placement.skill.epCost ?? 0;
    const epReservationId =
      skillEpCost > 0
        ? `${reservationIdPrefix}-skill-ep-${idx}-${placement.skill.id}-${placement.startSlot}`
        : undefined;

    let reservedMp = 0;
    if (placement.skill.mpCost <= mpBalance.available) {
      const mpReserveResult = reserveResource(mpBalance, resourceReservations, {
        id: mpReservationId,
        resourceType: 'MP',
        amount: placement.skill.mpCost,
        target: {
          kind: 'skill',
          skillReservationId,
          skillId: placement.skill.id,
          startSlot: placement.startSlot,
          endSlot: placement.endSlot,
        },
      });
      mpBalance = mpReserveResult.balance;
      resourceReservations = mpReserveResult.reservations;
      reservedMp = placement.skill.mpCost;
    }

    let reservedEp = 0;
    if (skillEpCost > 0 && epReservationId) {
      totalReservedEpRequired += skillEpCost;
      if (skillEpCost <= epBalance.available) {
        const epReserveResult = reserveResource(epBalance, resourceReservations, {
          id: epReservationId,
          resourceType: 'EP',
          amount: skillEpCost,
          target: {
            kind: 'skill',
            skillReservationId,
            skillId: placement.skill.id,
            startSlot: placement.startSlot,
            endSlot: placement.endSlot,
          },
        });
        epBalance = epReserveResult.balance;
        resourceReservations = epReserveResult.reservations;
        reservedEp = skillEpCost;
      } else if (!epInsufficientRecorded) {
        epInsufficientRecorded = true;
        errors.push({
          code: 'INSUFFICIENT_EP',
          message: `招式與指令總預留 EP 超過目前可用 EP（${availableEp}）`,
        });
      }
    }

    skillReservations.push({
      id: skillReservationId,
      skillId: placement.skill.id,
      startSlot: placement.startSlot,
      endSlot: placement.endSlot,
      reservedMp,
      mpReservationId,
      ...(epReservationId ? { reservedEp, epReservationId } : {}),
      status: 'reserved',
      resolvedSlotCount: 0,
      hasAnySucceededCommand: false,
      tookHpDamageInRange: false,
    });

    for (let slot = placement.startSlot; slot <= placement.endSlot; slot += 1) {
      slotToSkillIdMap.set(slot, skillReservationId);
    }
  });

  const plannedCommands: PlannedCommand[] = [];

  commands.forEach((commandType, slotIndex) => {
    const epCost = config.ep.commandCost[commandType];
    totalReservedEpRequired += epCost;
    const epReservationId = `${reservationIdPrefix}-ep-slot-${slotIndex}`;
    const skillReservationId = slotToSkillIdMap.get(slotIndex) ?? null;

    if (epCost <= epBalance.available) {
      const epReserveResult = reserveResource(epBalance, resourceReservations, {
        id: epReservationId,
        resourceType: 'EP',
        amount: epCost,
        target: {
          kind: 'command',
          slotIndex,
          commandType,
        },
      });
      epBalance = epReserveResult.balance;
      resourceReservations = epReserveResult.reservations;
    } else if (!epInsufficientRecorded) {
      epInsufficientRecorded = true;
      errors.push({
        code: 'INSUFFICIENT_EP',
        message: `指令總預留 EP 超過目前可用 EP（${availableEp}）`,
      });
    }

    plannedCommands.push({
      slotIndex,
      commandType,
      isUsedBySkill: skillReservationId !== null,
      skillReservationId,
      epReservationId,
      reservedEp: epCost,
    });
  });

  if (totalReservedEpRequired > availableEp && !epInsufficientRecorded) {
    errors.push({
      code: 'INSUFFICIENT_EP',
      message: `指令總預留 EP（${totalReservedEpRequired}）超過目前可用 EP（${availableEp}）`,
    });
  }

  return {
    commands: plannedCommands,
    skillReservations,
    resourceReservations,
    totalReservedMp: skillValidation.totalMpCost,
    totalReservedEp: totalReservedEpRequired,
    isValid: errors.length === 0,
    validationErrors: errors,
  };
}

/**
 * 交鋒前深度驗證既有 BattlePlan（防止外部手動建構無效計畫、重複預留或超額消耗）。
 */
export function validateExistingBattlePlan(
  plan: BattlePlan,
  fighter: Pick<FighterBattleState, 'mp' | 'ep'>,
  config: BattleConfig,
): readonly PlanValidationError[] {
  const commandTypes = plan.commands.map((cmd) => cmd.commandType);
  const errors: PlanValidationError[] = [...validateCommandList(commandTypes, config)];

  // 驗證槽位索引與指令預留金額是否正確
  let expectedEpSum = 0;
  const epReservationMap = new Map<string, ResourceReservation>();
  const mpReservationMap = new Map<string, ResourceReservation>();

  for (const reservation of plan.resourceReservations) {
    if (reservation.resourceType === 'EP') {
      epReservationMap.set(reservation.id, reservation);
    } else {
      mpReservationMap.set(reservation.id, reservation);
    }
  }

  const integrity = validateReservationIntegrity(plan.resourceReservations, {
    MP: fighter.mp.available,
    EP: fighter.ep.available,
  });

  if (integrity.hasDuplicateReservation) {
    errors.push({
      code: 'DUPLICATE_RESOURCE_RESERVATION',
      message: '謀略計畫包含重複的資源預留項目',
    });
  }
  if (integrity.exceedsMp) {
    errors.push({
      code: 'INSUFFICIENT_MP',
      message: `預留 MP 超過目前可用 MP（${fighter.mp.available}）`,
    });
  }
  if (integrity.exceedsEp) {
    errors.push({
      code: 'INSUFFICIENT_EP',
      message: `預留 EP 超過目前可用 EP（${fighter.ep.available}）`,
    });
  }

  plan.commands.forEach((cmd, index) => {
    if (cmd.slotIndex !== index) {
      errors.push({
        code: 'INVALID_SLOT_COUNT',
        message: `第 ${index + 1} 格指令的槽位索引（${cmd.slotIndex}）不一致`,
      });
    }
    const configuredEp = config.ep.commandCost[cmd.commandType];
    expectedEpSum += configuredEp;
    const epRes = epReservationMap.get(cmd.epReservationId);
    if (
      !epRes ||
      epRes.consumed ||
      epRes.released ||
      epRes.amount !== configuredEp ||
      epRes.target.kind !== 'command' ||
      epRes.target.slotIndex !== index
    ) {
      errors.push({
        code: 'DUPLICATE_RESOURCE_RESERVATION',
        message: `第 ${index + 1} 格指令缺少 EP 預留或預留資料不一致`,
      });
    }
  });

  let expectedMpSum = 0;
  for (const skillRes of plan.skillReservations) {
    const skill = findSkillById(skillRes.skillId, config);
    const expectedMp = skill?.mpCost ?? 0;
    const expectedSkillEp = skill?.epCost ?? 0;
    expectedMpSum += expectedMp;
    expectedEpSum += expectedSkillEp;
    const mpRes = mpReservationMap.get(skillRes.mpReservationId);
    if (
      !mpRes ||
      mpRes.consumed ||
      mpRes.released ||
      mpRes.amount !== expectedMp ||
      mpRes.target.kind !== 'skill' ||
      mpRes.target.skillReservationId !== skillRes.id
    ) {
      errors.push({
        code: 'DUPLICATE_RESOURCE_RESERVATION',
        message: `招式 ${skillRes.skillId} 缺少 MP 預留或預留資料不一致`,
      });
    }
    if (expectedSkillEp > 0) {
      const epRes = skillRes.epReservationId
        ? epReservationMap.get(skillRes.epReservationId)
        : undefined;
      if (
        !epRes ||
        epRes.consumed ||
        epRes.released ||
        epRes.amount !== expectedSkillEp ||
        epRes.target.kind !== 'skill' ||
        epRes.target.skillReservationId !== skillRes.id
      ) {
        errors.push({
          code: 'DUPLICATE_RESOURCE_RESERVATION',
          message: `招式 ${skillRes.skillId} 缺少 EP 預留或預留資料不一致`,
        });
      }
    }
  }

  if (expectedEpSum !== plan.totalReservedEp) {
    errors.push({
      code: 'INSUFFICIENT_EP',
      message: `計畫預留 EP 總計（${plan.totalReservedEp}）與指令及招式消耗總和（${expectedEpSum}）不符`,
    });
  }

  if (expectedMpSum !== plan.totalReservedMp) {
    errors.push({
      code: 'INSUFFICIENT_MP',
      message: `計畫預留 MP 總計（${plan.totalReservedMp}）與招式消耗總和（${expectedMpSum}）不符`,
    });
  }

  return errors;
}
