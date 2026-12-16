import type { SkillPlacementInput } from '../../application/battle-planner.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { CommandPool, CommandType } from '../../domain/types/command.ts';

export type SequenceItem =
  | {
      readonly uid: string;
      readonly startSlot: number;
      readonly kind: 'command';
      readonly commandType: CommandType;
    }
  | {
      readonly uid: string;
      readonly startSlot: number;
      readonly kind: 'skill';
      readonly skillId: string;
      readonly sequence: readonly CommandType[];
    };

let nextSequenceUid = 1;

export function createSequenceUid(): string {
  const uid = `seq-${nextSequenceUid}`;
  nextSequenceUid += 1;
  return uid;
}

export function getItemSlotCount(item: SequenceItem): number {
  return item.kind === 'command' ? 1 : item.sequence.length;
}

export function getUsedSlotCount(items: readonly SequenceItem[]): number {
  let total = 0;
  for (const item of items) {
    total += getItemSlotCount(item);
  }
  return total;
}

export function getPlacedCommandsList(items: readonly SequenceItem[]): readonly CommandType[] {
  const sorted = [...items].sort((a, b) => a.startSlot - b.startSlot);
  const commands: CommandType[] = [];
  for (const item of sorted) {
    if (item.kind === 'command') {
      commands.push(item.commandType);
    } else {
      commands.push(...item.sequence);
    }
  }
  return commands;
}

export function canPlaceAtSlot(
  items: readonly SequenceItem[],
  startSlot: number,
  length: number,
  totalSlots: number,
  excludeUid?: string,
): boolean {
  if (startSlot < 0 || length <= 0 || startSlot + length > totalSlots) {
    return false;
  }
  const endSlot = startSlot + length - 1;
  for (const item of items) {
    if (excludeUid && item.uid === excludeUid) {
      continue;
    }
    const itemStart = item.startSlot;
    const itemEnd = item.startSlot + getItemSlotCount(item) - 1;
    if (startSlot <= itemEnd && endSlot >= itemStart) {
      return false;
    }
  }
  return true;
}

export function findFirstAvailableSlot(
  items: readonly SequenceItem[],
  length: number,
  totalSlots: number,
): number | null {
  for (let slot = 0; slot <= totalSlots - length; slot += 1) {
    if (canPlaceAtSlot(items, slot, length, totalSlots)) {
      return slot;
    }
  }
  return null;
}

export function derivePlanInputs(
  items: readonly SequenceItem[],
  totalSlots: number,
): {
  readonly commands: readonly CommandType[];
  readonly skillPlacements: readonly SkillPlacementInput[];
  readonly isComplete: boolean;
} {
  const sorted = [...items].sort((a, b) => a.startSlot - b.startSlot);
  let expectedSlot = 0;
  let isComplete = true;

  for (const item of sorted) {
    if (item.startSlot !== expectedSlot) {
      isComplete = false;
      break;
    }
    expectedSlot += getItemSlotCount(item);
  }
  if (expectedSlot !== totalSlots) {
    isComplete = false;
  }

  if (!isComplete) {
    return {
      commands: getPlacedCommandsList(sorted),
      skillPlacements: [],
      isComplete: false,
    };
  }

  const commands: CommandType[] = [];
  const skillPlacements: SkillPlacementInput[] = [];

  for (const item of sorted) {
    if (item.kind === 'command') {
      commands.push(item.commandType);
      continue;
    }
    skillPlacements.push({ skillId: item.skillId, startSlot: item.startSlot });
    commands.push(...item.sequence);
  }

  return { commands, skillPlacements, isComplete: true };
}

export function canFitSequenceInPool(
  sequence: readonly CommandType[],
  remainingPool: CommandPool,
): boolean {
  if (sequence.length === 0) {
    return false;
  }
  const needed: Record<CommandType, number> = { AW: 0, AF: 0, AE: 0, D: 0, B: 0 };
  for (const cmd of sequence) {
    needed[cmd] += 1;
    if (needed[cmd] > remainingPool[cmd]) {
      return false;
    }
  }
  return true;
}

export function countPossibleSkillFormations(
  sequence: readonly CommandType[],
  remainingPool: CommandPool,
): number {
  if (sequence.length === 0) {
    return 0;
  }
  const needed: Record<CommandType, number> = { AW: 0, AF: 0, AE: 0, D: 0, B: 0 };
  for (const cmd of sequence) {
    needed[cmd] += 1;
  }
  let count = Number.POSITIVE_INFINITY;
  for (const cmd of Object.keys(needed) as CommandType[]) {
    if (needed[cmd] > 0) {
      count = Math.min(count, Math.floor(remainingPool[cmd] / needed[cmd]));
    }
  }
  return Number.isFinite(count) ? count : 0;
}

export function getSequenceEpCost(sequence: readonly CommandType[], config: BattleConfig): number {
  let total = 0;
  for (const cmd of sequence) {
    total += config.ep.commandCost[cmd];
  }
  return total;
}

export function getPlannedResourceUsage(
  items: readonly SequenceItem[],
  config: BattleConfig,
): { readonly reservedMp: number; readonly reservedEp: number } {
  let reservedEp = getSequenceEpCost(getPlacedCommandsList(items), config);
  let reservedMp = 0;
  for (const item of items) {
    if (item.kind !== 'skill') {
      continue;
    }
    const skill = config.skills.find((s) => s.id === item.skillId);
    reservedMp += skill?.mpCost ?? 0;
    reservedEp += skill?.epCost ?? 0;
  }
  return { reservedMp, reservedEp };
}
