import type { CommandType } from './command.ts';

export const RESOURCE_TYPES = ['HP', 'MP', 'EP', 'RP'] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const RESERVABLE_RESOURCE_TYPES = ['MP', 'EP'] as const;

export type ReservableResourceType = (typeof RESERVABLE_RESOURCE_TYPES)[number];

/**
 * 可預留資源（MP / EP）的三態數值：
 * - current：目前實際持有的資源
 * - reserved：已經被規劃占用的預留資源
 * - available：目前尚可自由使用的資源（current - reserved）
 */
export interface ResourceBalance {
  readonly current: number;
  readonly reserved: number;
  readonly available: number;
}

/**
 * 預留資源對應的目標來源（單一指令或單一招式配置）。
 */
export type ResourceReservationTarget =
  | {
      readonly kind: 'command';
      readonly slotIndex: number;
      readonly commandType: CommandType;
    }
  | {
      readonly kind: 'skill';
      readonly skillReservationId: string;
      readonly skillId: string;
      readonly startSlot: number;
      readonly endSlot: number;
    };

/**
 * 單筆資源預留紀錄（對應規格第十節 ResourceReservation）。
 */
export interface ResourceReservation {
  readonly id: string;
  readonly resourceType: ReservableResourceType;
  readonly amount: number;
  readonly target: ResourceReservationTarget;
  readonly consumed: boolean;
  readonly released: boolean;
}
