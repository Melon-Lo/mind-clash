import { describe, expect, it } from 'vitest';

import {
  type BattleConfig,
  buildBattlePlan,
  type CommandType,
  createBattleConfig,
  findCandidateSkillPlacements,
  updateSkillProgressOnSlot,
  validateSkillPlacements,
} from '../index.ts';

function makeSkillConfig(): BattleConfig {
  return createBattleConfig({
    skills: [
      {
        id: 'flame',
        name: '火焰',
        sequence: ['AF', 'AF'],
        mpCost: 4,
        effects: [{ type: 'unconfigured', note: 'flame placeholder' }],
      },
      {
        id: 'torrent',
        name: '急流',
        sequence: ['AW', 'AW'],
        mpCost: 3,
        effects: [{ type: 'unconfigured', note: 'torrent placeholder' }],
      },
      {
        id: 'combo_three',
        name: '三連擊',
        sequence: ['AF', 'AF', 'AW'],
        mpCost: 5,
        effects: [{ type: 'unconfigured' }],
      },
    ],
  });
}

describe('skill-resolver', () => {
  it('identifies consecutive skill intervals and allows optional skill skipping', () => {
    const config = makeSkillConfig();
    const commands: readonly CommandType[] = ['AF', 'AF', 'AW', 'AW', 'D', 'B'];

    const candidates = findCandidateSkillPlacements(commands, config);
    expect(candidates.map((c) => `${c.skill.id}@${c.startSlot}-${c.endSlot}`)).toEqual([
      'flame@0-1',
      'torrent@2-3',
      'combo_three@0-2',
    ]);

    // Player can choose 0 skills even if sequences match
    const noSkillPlan = buildBattlePlan({
      commands,
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
    });
    expect(noSkillPlan.isValid).toBe(true);
    expect(noSkillPlan.skillReservations).toHaveLength(0);
    expect(noSkillPlan.totalReservedMp).toBe(0);
  });

  it('prevents one command slot from participating in two overlapping skills and rejects mismatched sequences', () => {
    const config = makeSkillConfig();
    const commands: readonly CommandType[] = ['AF', 'AF', 'AW', 'AW', 'D', 'B'];

    const overlapValidation = validateSkillPlacements(
      commands,
      [
        { skillId: 'flame', startSlot: 0 },
        { skillId: 'combo_three', startSlot: 0 },
      ],
      10,
      config,
    );
    expect(overlapValidation.errors.some((e) => e.code === 'DUPLICATE_COMMAND_SKILL_USAGE')).toBe(
      true,
    );

    const mismatchValidation = validateSkillPlacements(
      commands,
      [{ skillId: 'flame', startSlot: 1 }], // slot 1..2 is AF + AW, not AF + AF
      10,
      config,
    );
    expect(mismatchValidation.errors.some((e) => e.code === 'SKILL_SEQUENCE_MISMATCH')).toBe(true);
  });

  it('succeeds and consumes MP only when all slots resolve, >=1 command succeeds, and 0 HP damage is taken (RP loss is allowed)', () => {
    const config = makeSkillConfig();
    const commands: readonly CommandType[] = ['AF', 'AF', 'AW', 'AW', 'D', 'B'];
    const plan = buildBattlePlan({
      commands,
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
    });
    expect(plan.isValid).toBe(true);

    const initialMp = { current: 10, reserved: 4, available: 6 };

    // Slot 0: command failed (e.g., same-attribute RP loss), no HP damage taken
    const step0 = updateSkillProgressOnSlot(plan, initialMp, 0, false, false, config);
    expect(step0.mpConsumed).toBe(0);
    expect(step0.mpReleased).toBe(0);
    expect(step0.evaluations).toHaveLength(0);
    expect(step0.plan.skillReservations[0].status).toBe('in_progress');

    // Slot 1: command succeeded, no HP damage -> triggers skill and consumes 4 MP
    const step1 = updateSkillProgressOnSlot(step0.plan, step0.mpBalance, 1, true, false, config);
    expect(step1.mpConsumed).toBe(4);
    expect(step1.mpReleased).toBe(0);
    expect(step1.mpBalance).toEqual({ current: 6, reserved: 0, available: 6 });
    expect(step1.plan.skillReservations[0].status).toBe('succeeded');
    expect(step1.evaluations).toHaveLength(1);
    expect(step1.evaluations[0].triggered).toBe(true);
  });

  it('fails and releases reserved MP if HP damage was taken inside range or no constituent command succeeded', () => {
    const config = makeSkillConfig();
    const commands: readonly CommandType[] = ['AF', 'AF', 'AW', 'AW', 'D', 'B'];

    // Case 1: took HP damage on slot 0, succeeded on slot 1 -> fails and releases MP at endSlot
    const planWithDamage = buildBattlePlan({
      commands,
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
    });
    const mpAfterReserve = { current: 10, reserved: 4, available: 6 };

    const dmgStep0 = updateSkillProgressOnSlot(
      planWithDamage,
      mpAfterReserve,
      0,
      false,
      true,
      config,
    );
    const dmgStep1 = updateSkillProgressOnSlot(
      dmgStep0.plan,
      dmgStep0.mpBalance,
      1,
      true,
      false,
      config,
    );
    expect(dmgStep1.mpConsumed).toBe(0);
    expect(dmgStep1.mpReleased).toBe(4);
    expect(dmgStep1.mpBalance).toEqual({ current: 10, reserved: 0, available: 10 });
    expect(dmgStep1.plan.skillReservations[0].status).toBe('failed');
    expect(dmgStep1.evaluations[0].failureReasons).toContain('took_hp_damage');

    // Case 2: 0 HP damage, but neither command succeeded -> fails and releases MP
    const planNoSuccess = buildBattlePlan({
      commands,
      skillPlacements: [{ skillId: 'torrent', startSlot: 2 }],
      availableMp: 10,
      availableEp: 10,
      config,
    });
    const mpTorrentReserve = { current: 10, reserved: 3, available: 7 };
    const noSucStep2 = updateSkillProgressOnSlot(
      planNoSuccess,
      mpTorrentReserve,
      2,
      false,
      false,
      config,
    );
    const noSucStep3 = updateSkillProgressOnSlot(
      noSucStep2.plan,
      noSucStep2.mpBalance,
      3,
      false,
      false,
      config,
    );
    expect(noSucStep3.mpConsumed).toBe(0);
    expect(noSucStep3.mpReleased).toBe(3);
    expect(noSucStep3.mpBalance).toEqual({
      current: 10,
      reserved: 0,
      available: 10,
    });
    expect(noSucStep3.evaluations[0].failureReasons).toContain('no_succeeded_command');
  });
});
