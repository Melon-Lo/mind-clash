import { describe, expect, it } from 'vitest';

import {
  applyRpZeroMultiplier,
  type BattleConfigOverrides,
  calculateAttackDamage,
  calculateBreakDamage,
  calculateBreakRawDamage,
  calculateNormalAttackRawDamage,
  type Character,
  createBattleConfig,
} from '../index.ts';

function makeCharacter(overrides: Partial<Character['stats']> = {}): Character {
  return {
    id: 'test-char',
    name: 'Tester',
    stats: {
      hp: 100,
      mp: 10,
      ep: 10,
      rp: 10,
      generalAtk: 6,
      elementalAtk: {
        water: 4,
        fire: 5,
        earth: 7,
      },
      ...overrides,
    },
  };
}

function makeConfig(overrides: BattleConfigOverrides = {}) {
  return createBattleConfig({
    damage: {
      baseAttackDamage: {
        water: 10,
        fire: 12,
        earth: 14,
      },
      defendVsBreakGeneralAtkMultiplier: 2,
      ...overrides.damage,
    },
    ...overrides,
  });
}

describe('damage-calculator', () => {
  it('calculates normal attack raw damage as base + generalAtk + elementalAtk', () => {
    const config = makeConfig();
    const attacker = makeCharacter();

    expect(calculateNormalAttackRawDamage(attacker, 'water', config)).toBe(10 + 6 + 4);
    expect(calculateNormalAttackRawDamage(attacker, 'fire', config)).toBe(12 + 6 + 5);
    expect(calculateNormalAttackRawDamage(attacker, 'earth', config)).toBe(14 + 6 + 7);
  });

  it('calculates break damage using generalAtk + all three elementalAtk and configured multiplier', () => {
    const config = makeConfig({
      damage: {
        baseAttackDamage: { water: 10, fire: 10, earth: 10 },
        defendVsBreakGeneralAtkMultiplier: 2.5,
      },
    });
    const attacker = makeCharacter({ generalAtk: 7 });

    // (7 + 4 + 5 + 7) * 2.5 = 23 * 2.5 = 57.5 -> ceil = 58
    expect(calculateBreakRawDamage(attacker, config)).toBe(58);
  });

  it('does not apply 1.5x multiplier when rpAtStepStart > 0', () => {
    const config = makeConfig();
    const attacker = makeCharacter({
      generalAtk: 5,
      elementalAtk: { water: 5, fire: 0, earth: 0 },
    });

    const result = calculateAttackDamage(attacker, 1, 'water', config);
    expect(result.rawDamage).toBe(20);
    expect(result.rpAtStepStart).toBe(1);
    expect(result.rpZeroMultiplierApplied).toBe(false);
    expect(result.multiplier).toBe(1);
    expect(result.finalDamage).toBe(20);
  });

  it('applies 1.5x multiplier with Math.ceil when rpAtStepStart === 0', () => {
    const config = makeConfig();

    const evenCase = applyRpZeroMultiplier(10, 0, config);
    expect(evenCase.rpZeroMultiplierApplied).toBe(true);
    expect(evenCase.multiplier).toBe(1.5);
    expect(evenCase.finalDamage).toBe(15);

    const oddCase = applyRpZeroMultiplier(11, 0, config);
    expect(oddCase.rpZeroMultiplierApplied).toBe(true);
    expect(oddCase.multiplier).toBe(1.5);
    expect(oddCase.finalDamage).toBe(17);
  });

  it('applies 1.5x multiplier to break damage and any other HP damage source when rpAtStepStart === 0', () => {
    const config = makeConfig({
      damage: {
        baseAttackDamage: { water: 0, fire: 0, earth: 0 },
        defendVsBreakGeneralAtkMultiplier: 2,
      },
    });
    const breaker = makeCharacter({ generalAtk: 7 });

    // Raw break damage = (7 + 4 + 5 + 7) * 2 = 46 -> with RP=0 => 46 * 1.5 = 69
    const breakWithRpZero = calculateBreakDamage(breaker, 0, config);
    expect(breakWithRpZero.rawDamage).toBe(46);
    expect(breakWithRpZero.rpZeroMultiplierApplied).toBe(true);
    expect(breakWithRpZero.finalDamage).toBe(69);

    // Arbitrary direct HP damage source also uses applyRpZeroMultiplier
    const genericDamage = applyRpZeroMultiplier(15, 0, config);
    expect(genericDamage.finalDamage).toBe(23);
  });

  it('does not mark multiplier as applied when rawDamage is 0 even if rpAtStepStart is 0', () => {
    const config = makeConfig();
    const zeroDamage = applyRpZeroMultiplier(0, 0, config);
    expect(zeroDamage.rawDamage).toBe(0);
    expect(zeroDamage.finalDamage).toBe(0);
    expect(zeroDamage.rpZeroMultiplierApplied).toBe(false);
  });
});
