import type { CommandType } from './command.ts';
import type { ResourceReservation } from './resource.ts';

/**
 * 玩家在本回合謀略階段安排的單一指令（對應規格第十節 PlannedCommand）。
 */
export interface PlannedCommand {
  readonly slotIndex: number;
  readonly commandType: CommandType;
  readonly isUsedBySkill: boolean;
  readonly skillReservationId: string | null;
  readonly epReservationId: string;
  readonly reservedEp: number;
}

export const SKILL_RESERVATION_STATUSES = [
  'reserved',
  'in_progress',
  'succeeded',
  'failed',
  'cancelled',
] as const;

export type SkillReservationStatus = (typeof SKILL_RESERVATION_STATUSES)[number];

/**
 * 已配置的單一招式預留與執行進度（對應規格第十節 SkillReservation）。
 */
export interface SkillReservation {
  readonly id: string;
  readonly skillId: string;
  readonly startSlot: number;
  readonly endSlot: number;
  readonly reservedMp: number;
  readonly mpReservationId: string;
  readonly reservedEp?: number;
  readonly epReservationId?: string;
  readonly status: SkillReservationStatus;
  readonly resolvedSlotCount: number;
  readonly hasAnySucceededCommand: boolean;
  readonly tookHpDamageInRange: boolean;
}

export const PLAN_VALIDATION_ERROR_CODES = [
  'INVALID_SLOT_COUNT',
  'EXCEEDS_COMMAND_POOL',
  'INSUFFICIENT_EP',
  'INSUFFICIENT_MP',
  'UNKNOWN_SKILL',
  'INVALID_SKILL_RANGE',
  'SKILL_SEQUENCE_MISMATCH',
  'DUPLICATE_COMMAND_SKILL_USAGE',
  'DUPLICATE_RESOURCE_RESERVATION',
] as const;

export type PlanValidationErrorCode = (typeof PLAN_VALIDATION_ERROR_CODES)[number];

export interface PlanValidationError {
  readonly code: PlanValidationErrorCode;
  readonly message: string;
}

/**
 * 一方在謀略階段的完整戰鬥規劃（對應規格第十節 BattlePlan）。
 */
export interface BattlePlan {
  readonly commands: readonly PlannedCommand[];
  readonly skillReservations: readonly SkillReservation[];
  readonly resourceReservations: readonly ResourceReservation[];
  readonly totalReservedMp: number;
  readonly totalReservedEp: number;
  readonly isValid: boolean;
  readonly validationErrors: readonly PlanValidationError[];
}
