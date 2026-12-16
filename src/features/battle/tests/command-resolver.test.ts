import { describe, expect, it } from 'vitest';

import {
  type BattleConfig,
  type Character,
  type CommandType,
  createBattleConfig,
  doesAttributeBeat,
  resolveAttributeMatchup,
  resolveCommandClash,
} from '../index.ts';

function makeCharacter(id: string, overrides: Partial<Character['stats']> = {}): Character {
  return {
    id,
    name: id,
    stats: {
      hp: 100,
      mp: 10,
      ep: 10,
      rp: 10,
      generalAtk: 10,
      elementalAtk: {
        water: 5,
        fire: 5,
        earth: 5,
      },
      ...overrides,
    },
  };
}

function makeTestConfig(): BattleConfig {
  return createBattleConfig({
    damage: {
      baseAttackDamage: {
        water: 5,
        fire: 5,
        earth: 5,
      },
      defendVsBreakGeneralAtkMultiplier: 2,
    },
    rp: {
      sameAttributeClashLoss: 3,
      attackVsDefendAttackerLoss: 4,
      attackVsDefendDefenderGain: 2,
      defendVsBreakDefenderLoss: 5,
    },
    ep: {
      commandCost: { AW: 1, AF: 1, AE: 1, D: 1, B: 1 },
      attackSuccessRecovery: 2,
      defendVsBreakGain: 4,
    },
  });
}

function runClash(
  cmdA: CommandType,
  cmdB: CommandType,
  rpA = 10,
  rpB = 10,
  config = makeTestConfig(),
) {
  const charA = makeCharacter('A', { rp: rpA });
  const charB = makeCharacter('B', { rp: rpB });
  return resolveCommandClash(
    { side: 'playerA', character: charA, commandType: cmdA, rpAtStepStart: rpA },
    { side: 'playerB', character: charB, commandType: cmdB, rpAtStepStart: rpB },
    config,
  );
}

describe('attribute-rules', () => {
  it('enforces water > fire > earth > water cycle', () => {
    const config = makeTestConfig();
    const map = config.attributeAdvantageMap;

    expect(doesAttributeBeat('water', 'fire', map)).toBe(true);
    expect(doesAttributeBeat('fire', 'earth', map)).toBe(true);
    expect(doesAttributeBeat('earth', 'water', map)).toBe(true);

    expect(doesAttributeBeat('fire', 'water', map)).toBe(false);
    expect(doesAttributeBeat('earth', 'fire', map)).toBe(false);
    expect(doesAttributeBeat('water', 'earth', map)).toBe(false);

    expect(resolveAttributeMatchup('water', 'fire', map)).toBe('advantage');
    expect(resolveAttributeMatchup('fire', 'water', map)).toBe('disadvantage');
    expect(resolveAttributeMatchup('earth', 'earth', map)).toBe('same');
  });
});

describe('command-resolver: six command interactions', () => {
  it('Attack vs Attack: water beats fire, fire beats earth, earth beats water', () => {
    const wf = runClash('AW', 'AF');
    expect(wf.interactionType).toBe('attack_vs_attack');
    expect(wf.attributeMatchupForPlayerA).toBe('advantage');
    expect(wf.sides.playerA.commandSucceeded).toBe(true);
    expect(wf.sides.playerA.attackSucceeded).toBe(true);
    expect(wf.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(wf.sides.playerA.epRecovery).toBe(2);
    expect(wf.sides.playerB.commandSucceeded).toBe(false);
    expect(wf.sides.playerB.damageTaken.finalDamage).toBe(20);

    const fe = runClash('AF', 'AE');
    expect(fe.attributeMatchupForPlayerA).toBe('advantage');
    expect(fe.sides.playerB.damageTaken.finalDamage).toBe(20);

    const ew = runClash('AE', 'AW');
    expect(ew.attributeMatchupForPlayerA).toBe('advantage');
    expect(ew.sides.playerB.damageTaken.finalDamage).toBe(20);

    // Reverse orientation (B beats A)
    const fw = runClash('AF', 'AW');
    expect(fw.attributeMatchupForPlayerA).toBe('disadvantage');
    expect(fw.sides.playerB.commandSucceeded).toBe(true);
    expect(fw.sides.playerA.damageTaken.finalDamage).toBe(20);
  });

  it('Attack vs Attack (same attribute, both RP > 0): no HP damage, both lose RP, both fail', () => {
    const res = runClash('AF', 'AF', 8, 6);
    expect(res.interactionType).toBe('attack_vs_attack');
    expect(res.attributeMatchupForPlayerA).toBe('same');
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerA.rpChange).toBe(-3);
    expect(res.sides.playerB.rpChange).toBe(-3);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerB.commandSucceeded).toBe(false);
  });

  it('Attack vs Attack (same attribute, only one side RP=0 at start): only RP=0 side takes HP damage with 1.5x multiplier, other side succeeds and still loses RP', () => {
    const res = runClash('AW', 'AW', 5, 0);
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerA.rpChange).toBe(-3);
    expect(res.sides.playerA.commandSucceeded).toBe(true);
    expect(res.sides.playerA.attackSucceeded).toBe(true);
    expect(res.sides.playerA.epRecovery).toBe(2);

    // B's RP was 0 at step start -> raw 20 * 1.5 = 30
    expect(res.sides.playerB.damageTaken.rawDamage).toBe(20);
    expect(res.sides.playerB.damageTaken.rpZeroMultiplierApplied).toBe(true);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(30);
    expect(res.sides.playerB.commandSucceeded).toBe(false);
    expect(res.sides.playerB.epRecovery).toBe(0);
  });

  it('Attack vs Attack (same attribute, both RP=0 at start): both take 1.5x HP damage and both commands fail', () => {
    const res = runClash('AE', 'AE', 0, 0);
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(30);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(30);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerB.commandSucceeded).toBe(false);
    expect(res.sides.playerA.epRecovery).toBe(0);
    expect(res.sides.playerB.epRecovery).toBe(0);
  });

  it('Attack vs Defend: blocks completely regardless of ATK, attacker loses RP, defender gains RP and succeeds', () => {
    const config = makeTestConfig();
    const highAtk = makeCharacter('A', {
      generalAtk: 999,
      elementalAtk: { water: 999, fire: 999, earth: 999 },
      rp: 10,
    });
    const defender = makeCharacter('B', { rp: 0 });

    const res = resolveCommandClash(
      { side: 'playerA', character: highAtk, commandType: 'AF', rpAtStepStart: 10 },
      { side: 'playerB', character: defender, commandType: 'D', rpAtStepStart: 0 },
      config,
    );

    expect(res.interactionType).toBe('attack_vs_defend');
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerA.rpChange).toBe(-4);
    expect(res.sides.playerB.rpChange).toBe(2);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerB.commandSucceeded).toBe(true);
  });

  it('Attack vs Break: attacker succeeds and deals HP damage to breaker', () => {
    const res = runClash('B', 'AE');
    expect(res.interactionType).toBe('attack_vs_break');
    expect(res.sides.playerB.commandSucceeded).toBe(true);
    expect(res.sides.playerB.attackSucceeded).toBe(true);
    expect(res.sides.playerB.epRecovery).toBe(2);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(20);
  });

  it('Defend vs Defend: no HP damage and no side effects', () => {
    const res = runClash('D', 'D');
    expect(res.interactionType).toBe('defend_vs_defend');
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerA.rpChange).toBe(0);
    expect(res.sides.playerB.rpChange).toBe(0);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerB.commandSucceeded).toBe(false);
  });

  it('Defend vs Break: defender takes (generalAtk + 3 elementalAtk)-based break damage & loses RP, breaker gains EP and succeeds', () => {
    const res = runClash('D', 'B', 10, 10);
    expect(res.interactionType).toBe('defend_vs_break');
    // Breaker totalAtk = 10 + 5 + 5 + 5 = 25, multiplier = 2 => raw 50
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(50);
    expect(res.sides.playerA.rpChange).toBe(-5);
    expect(res.sides.playerA.commandSucceeded).toBe(false);

    expect(res.sides.playerB.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerB.epRecovery).toBe(4);
    expect(res.sides.playerB.commandSucceeded).toBe(true);
  });

  it('Break vs Break: no HP damage and no side effects', () => {
    const res = runClash('B', 'B');
    expect(res.interactionType).toBe('break_vs_break');
    expect(res.sides.playerA.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerB.damageTaken.finalDamage).toBe(0);
    expect(res.sides.playerA.rpChange).toBe(0);
    expect(res.sides.playerB.rpChange).toBe(0);
    expect(res.sides.playerA.commandSucceeded).toBe(false);
    expect(res.sides.playerB.commandSucceeded).toBe(false);
  });

  it('applies 1.5x critical hit damage when attacker attack hits and rng triggers critRate', () => {
    const config = makeTestConfig();
    const attacker = makeCharacter('A', { critRate: 10 });
    const defender = makeCharacter('B', { critRate: 10 });

    const critRes = resolveCommandClash(
      { side: 'playerA', character: attacker, commandType: 'AW', rpAtStepStart: 10 },
      { side: 'playerB', character: defender, commandType: 'AF', rpAtStepStart: 10 },
      config,
      () => 0.05,
    );
    expect(critRes.sides.playerB.damageTaken.rawDamage).toBe(20);
    expect(critRes.sides.playerB.damageTaken.criticalHitApplied).toBe(true);
    expect(critRes.sides.playerB.damageTaken.multiplier).toBe(1.5);
    expect(critRes.sides.playerB.damageTaken.finalDamage).toBe(30);

    const nonCritRes = resolveCommandClash(
      { side: 'playerA', character: attacker, commandType: 'AW', rpAtStepStart: 10 },
      { side: 'playerB', character: defender, commandType: 'AF', rpAtStepStart: 10 },
      config,
      () => 0.15,
    );
    expect(nonCritRes.sides.playerB.damageTaken.criticalHitApplied).toBe(false);
    expect(nonCritRes.sides.playerB.damageTaken.multiplier).toBe(1);
    expect(nonCritRes.sides.playerB.damageTaken.finalDamage).toBe(20);
  });
});
