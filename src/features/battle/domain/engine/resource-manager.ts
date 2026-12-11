import type {
  ReservableResourceType,
  ResourceBalance,
  ResourceReservation,
  ResourceReservationTarget,
} from '../types/resource.ts';

export interface ReservationOperationResult {
  readonly balance: ResourceBalance;
  readonly reservations: readonly ResourceReservation[];
  readonly reservation: ResourceReservation;
}

export interface ConsumeReservationResult extends ReservationOperationResult {
  readonly consumedAmount: number;
}

export interface ReleaseReservationResult extends ReservationOperationResult {
  readonly releasedAmount: number;
}

export interface ReleaseAllReservationsResult {
  readonly balance: ResourceBalance;
  readonly reservations: readonly ResourceReservation[];
  readonly releasedReservations: readonly ResourceReservation[];
}

/**
 * 計算剩餘可用資源：Available = Current - Reserved。
 */
export function calculateAvailableResource(current: number, reserved: number): number {
  return Math.max(0, current - reserved);
}

/**
 * 建立不可變的資源狀態物件（current / reserved / available）。
 */
export function createResourceBalance(current: number, reserved = 0): ResourceBalance {
  const sanitizedCurrent = Math.max(0, current);
  const sanitizedReserved = Math.max(0, reserved);
  return {
    current: sanitizedCurrent,
    reserved: sanitizedReserved,
    available: calculateAvailableResource(sanitizedCurrent, sanitizedReserved),
  };
}

/**
 * 產生資源預留目標的唯一鍵，防止同一指令槽位或同一招式重複預留同一份資源。
 */
export function getReservationTargetKey(
  resourceType: ReservableResourceType,
  target: ResourceReservationTarget,
): string {
  if (target.kind === 'command') {
    return `${resourceType}:command:${target.slotIndex}`;
  }
  return `${resourceType}:skill:${target.skillReservationId}`;
}

/**
 * 檢查是否超過可用資源，並確認不重複預留相同目標或重複 ID。
 */
export function reserveResource(
  balance: ResourceBalance,
  reservations: readonly ResourceReservation[],
  params: {
    readonly id: string;
    readonly resourceType: ReservableResourceType;
    readonly amount: number;
    readonly target: ResourceReservationTarget;
  },
): ReservationOperationResult {
  const { id, resourceType, amount, target } = params;

  if (amount < 0) {
    throw new RangeError(`Reservation amount must be non-negative, received ${amount}`);
  }

  if (reservations.some((item) => item.id === id)) {
    throw new Error(`Duplicate resource reservation id: ${id}`);
  }

  const targetKey = getReservationTargetKey(resourceType, target);
  const hasActiveSameTarget = reservations.some(
    (item) =>
      !item.released &&
      !item.consumed &&
      getReservationTargetKey(item.resourceType, item.target) === targetKey,
  );
  if (hasActiveSameTarget) {
    throw new Error(`Duplicate resource reservation for target: ${targetKey}`);
  }

  if (amount > balance.available) {
    throw new Error(
      `Insufficient available ${resourceType}: requested ${amount}, available ${balance.available}`,
    );
  }

  const reservation: ResourceReservation = {
    id,
    resourceType,
    amount,
    target,
    consumed: false,
    released: false,
  };

  return {
    balance: createResourceBalance(balance.current, balance.reserved + amount),
    reservations: [...reservations, reservation],
    reservation,
  };
}

function findActiveReservationIndex(
  reservations: readonly ResourceReservation[],
  reservationId: string,
  expectedType?: ReservableResourceType,
): number {
  const index = reservations.findIndex((item) => item.id === reservationId);
  if (index === -1) {
    throw new Error(`Resource reservation not found: ${reservationId}`);
  }
  const target = reservations[index];
  if (expectedType && target.resourceType !== expectedType) {
    throw new Error(
      `Resource reservation ${reservationId} has type ${target.resourceType}, expected ${expectedType}`,
    );
  }
  if (target.consumed) {
    throw new Error(`Resource reservation ${reservationId} was already consumed`);
  }
  if (target.released) {
    throw new Error(`Resource reservation ${reservationId} was already released`);
  }
  return index;
}

/**
 * 實際消耗一筆預留資源（扣減 current 並同步解除該筆 reserved 占用）。
 */
export function consumeReservation(
  balance: ResourceBalance,
  reservations: readonly ResourceReservation[],
  reservationId: string,
  expectedType?: ReservableResourceType,
): ConsumeReservationResult {
  const index = findActiveReservationIndex(reservations, reservationId, expectedType);
  const existing = reservations[index];
  const consumedAmount = Math.min(balance.current, existing.amount);
  const updatedReservation: ResourceReservation = {
    ...existing,
    consumed: true,
  };

  const nextReservations = reservations.map((item, idx) =>
    idx === index ? updatedReservation : item,
  );
  const nextBalance = createResourceBalance(
    balance.current - consumedAmount,
    Math.max(0, balance.reserved - existing.amount),
  );

  return {
    balance: nextBalance,
    reservations: nextReservations,
    reservation: updatedReservation,
    consumedAmount,
  };
}

/**
 * 釋放一筆未消耗的預留資源（不扣減 current，僅釋放 reserved 使 available 回升）。
 */
export function releaseReservation(
  balance: ResourceBalance,
  reservations: readonly ResourceReservation[],
  reservationId: string,
  expectedType?: ReservableResourceType,
): ReleaseReservationResult {
  const index = findActiveReservationIndex(reservations, reservationId, expectedType);
  const existing = reservations[index];
  const updatedReservation: ResourceReservation = {
    ...existing,
    released: true,
  };

  const nextReservations = reservations.map((item, idx) =>
    idx === index ? updatedReservation : item,
  );
  const nextBalance = createResourceBalance(
    balance.current,
    Math.max(0, balance.reserved - existing.amount),
  );

  return {
    balance: nextBalance,
    reservations: nextReservations,
    reservation: updatedReservation,
    releasedAmount: existing.amount,
  };
}

/**
 * 回復目前資源（不影響既有的 reserved 占用，available 隨 current 同步增加）。
 */
export function recoverResource(balance: ResourceBalance, amount: number): ResourceBalance {
  if (amount <= 0) {
    return balance;
  }
  return createResourceBalance(balance.current + amount, balance.reserved);
}

/**
 * 釋放指定資源類型中所有尚未消耗也尚未釋放的預留（例如戰鬥提前結束時釋放剩餘 EP 與 MP）。
 */
export function releaseAllPendingReservations(
  balance: ResourceBalance,
  reservations: readonly ResourceReservation[],
  resourceType: ReservableResourceType,
): ReleaseAllReservationsResult {
  let releasedTotal = 0;
  const releasedReservations: ResourceReservation[] = [];

  const nextReservations = reservations.map((item) => {
    if (item.resourceType === resourceType && !item.consumed && !item.released) {
      releasedTotal += item.amount;
      const updated: ResourceReservation = { ...item, released: true };
      releasedReservations.push(updated);
      return updated;
    }
    return item;
  });

  const nextBalance = createResourceBalance(
    balance.current,
    Math.max(0, balance.reserved - releasedTotal),
  );

  return {
    balance: nextBalance,
    reservations: nextReservations,
    releasedReservations,
  };
}

/**
 * 驗證資源預留列表的完整性（無重複 ID、無重複目標、各預留總額未超過目前可用量）。
 */
export function validateReservationIntegrity(
  reservations: readonly ResourceReservation[],
  availableLimits: Readonly<Record<ReservableResourceType, number>>,
): {
  readonly isValid: boolean;
  readonly hasDuplicateReservation: boolean;
  readonly exceedsMp: boolean;
  readonly exceedsEp: boolean;
} {
  const seenIds = new Set<string>();
  const seenTargetKeys = new Set<string>();
  let hasDuplicateReservation = false;
  let totalMp = 0;
  let totalEp = 0;

  for (const item of reservations) {
    if (seenIds.has(item.id)) {
      hasDuplicateReservation = true;
    }
    seenIds.add(item.id);

    const key = getReservationTargetKey(item.resourceType, item.target);
    if (seenTargetKeys.has(key)) {
      hasDuplicateReservation = true;
    }
    seenTargetKeys.add(key);

    if (!item.consumed && !item.released) {
      if (item.resourceType === 'MP') {
        totalMp += item.amount;
      } else {
        totalEp += item.amount;
      }
    }
  }

  const exceedsMp = totalMp > availableLimits.MP;
  const exceedsEp = totalEp > availableLimits.EP;

  return {
    isValid: !hasDuplicateReservation && !exceedsMp && !exceedsEp,
    hasDuplicateReservation,
    exceedsMp,
    exceedsEp,
  };
}
