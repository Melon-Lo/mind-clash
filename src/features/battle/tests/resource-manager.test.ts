import { describe, expect, it } from 'vitest';

import {
  buildBattlePlan,
  type CommandType,
  consumeReservation,
  createBattleConfig,
  createResourceBalance,
  recoverResource,
  releaseAllPendingReservations,
  releaseReservation,
  reserveResource,
  type ResourceReservation,
} from '../index.ts';

function makeSixCommands(): readonly CommandType[] {
  return ['AF', 'AF', 'AW', 'AW', 'D', 'B'];
}

describe('resource-manager', () => {
  it('computes available = current - reserved cleanly', () => {
    const balance = createResourceBalance(10, 4);
    expect(balance).toEqual({ current: 10, reserved: 4, available: 6 });
  });

  it('prevents reserving beyond available MP or EP and prevents double reservation of the same target', () => {
    const config = createBattleConfig({
      ep: {
        commandCost: { AW: 2, AF: 2, AE: 2, D: 1, B: 1 },
        attackSuccessRecovery: 0,
        defendVsBreakGain: 0,
      },
      skills: [
        {
          id: 'flame',
          name: '火焰',
          sequence: ['AF', 'AF'],
          mpCost: 5,
          effects: [{ type: 'unconfigured' }],
        },
        {
          id: 'torrent',
          name: '急流',
          sequence: ['AW', 'AW'],
          mpCost: 5,
          effects: [{ type: 'unconfigured' }],
        },
      ],
    });

    // Required EP = 2+2+2+2+1+1 = 10, availableEp = 9 -> fails INSUFFICIENT_EP
    const insufficientEpPlan = buildBattlePlan({
      commands: makeSixCommands(),
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 9,
      config,
    });
    expect(insufficientEpPlan.isValid).toBe(false);
    expect(insufficientEpPlan.validationErrors.some((err) => err.code === 'INSUFFICIENT_EP')).toBe(
      true,
    );

    // Required MP = 5 + 5 = 10, availableMp = 8 -> fails INSUFFICIENT_MP
    const insufficientMpPlan = buildBattlePlan({
      commands: makeSixCommands(),
      skillPlacements: [
        { skillId: 'flame', startSlot: 0 },
        { skillId: 'torrent', startSlot: 2 },
      ],
      availableMp: 8,
      availableEp: 10,
      config,
    });
    expect(insufficientMpPlan.isValid).toBe(false);
    expect(insufficientMpPlan.validationErrors.some((err) => err.code === 'INSUFFICIENT_MP')).toBe(
      true,
    );

    // Direct reserveResource rejects duplicate target reservation and over-budget reservation
    const initial = createResourceBalance(5, 0);
    const first = reserveResource(initial, [], {
      id: 'ep-slot-0',
      resourceType: 'EP',
      amount: 3,
      target: { kind: 'command', slotIndex: 0, commandType: 'AF' },
    });
    expect(first.balance).toEqual({ current: 5, reserved: 3, available: 2 });

    expect(() =>
      reserveResource(first.balance, first.reservations, {
        id: 'ep-slot-0-dup',
        resourceType: 'EP',
        amount: 1,
        target: { kind: 'command', slotIndex: 0, commandType: 'AF' },
      }),
    ).toThrow(/Duplicate resource reservation/);

    expect(() =>
      reserveResource(first.balance, first.reservations, {
        id: 'ep-slot-1',
        resourceType: 'EP',
        amount: 3,
        target: { kind: 'command', slotIndex: 1, commandType: 'AW' },
      }),
    ).toThrow(/Insufficient available EP/);
  });

  it('consumes reserved resources accurately and releases unused reservations without deducting current', () => {
    let epBalance = createResourceBalance(10, 0);
    let reservations: readonly ResourceReservation[] = [];

    const r1 = reserveResource(epBalance, reservations, {
      id: 'ep-0',
      resourceType: 'EP',
      amount: 3,
      target: { kind: 'command', slotIndex: 0, commandType: 'AF' },
    });
    epBalance = r1.balance;
    reservations = r1.reservations;

    const r2 = reserveResource(epBalance, reservations, {
      id: 'ep-1',
      resourceType: 'EP',
      amount: 4,
      target: { kind: 'command', slotIndex: 1, commandType: 'AW' },
    });
    epBalance = r2.balance;
    reservations = r2.reservations;

    expect(epBalance).toEqual({ current: 10, reserved: 7, available: 3 });

    // Consume first reservation (3 EP): current 10 -> 7, reserved 7 -> 4, available stays 3
    const consumed = consumeReservation(epBalance, reservations, 'ep-0', 'EP');
    expect(consumed.consumedAmount).toBe(3);
    expect(consumed.balance).toEqual({ current: 7, reserved: 4, available: 3 });

    // Recover 2 EP: current 7 -> 9, reserved stays 4, available 3 -> 5
    const recovered = recoverResource(consumed.balance, 2);
    expect(recovered).toEqual({ current: 9, reserved: 4, available: 5 });

    // Release second reservation (4 EP): current stays 9, reserved 4 -> 0, available 5 -> 9
    const released = releaseReservation(recovered, consumed.reservations, 'ep-1', 'EP');
    expect(released.releasedAmount).toBe(4);
    expect(released.balance).toEqual({ current: 9, reserved: 0, available: 9 });
  });

  it('releases all pending reservations when battle ends early', () => {
    let epBalance = createResourceBalance(10, 0);
    let reservations: readonly ResourceReservation[] = [];

    for (let slot = 0; slot < 3; slot += 1) {
      const res = reserveResource(epBalance, reservations, {
        id: `ep-${slot}`,
        resourceType: 'EP',
        amount: 2,
        target: { kind: 'command', slotIndex: slot, commandType: 'AF' },
      });
      epBalance = res.balance;
      reservations = res.reservations;
    }

    // Slot 0 executed & consumed; slots 1 and 2 remain pending when battle terminates
    const afterSlot0 = consumeReservation(epBalance, reservations, 'ep-0', 'EP');
    expect(afterSlot0.balance).toEqual({ current: 8, reserved: 4, available: 4 });

    const releasePending = releaseAllPendingReservations(
      afterSlot0.balance,
      afterSlot0.reservations,
      'EP',
    );
    expect(releasePending.releasedReservations).toHaveLength(2);
    expect(releasePending.balance).toEqual({
      current: 8,
      reserved: 0,
      available: 8,
    });
  });
});
