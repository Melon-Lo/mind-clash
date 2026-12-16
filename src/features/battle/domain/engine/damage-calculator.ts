import type { BattleConfig } from '../types/battle-config.ts';
import type { DamageBreakdown } from '../types/battle-event.ts';
import type { AttributeType, Character } from '../types/character.ts';

/**
 * 建立未受到 HP 傷害時的傷害明細（確保記錄指令開始時的 RP 快照）。
 */
export function createZeroDamageBreakdown(rpAtStepStart: number): DamageBreakdown {
  return {
    rawDamage: 0,
    rpAtStepStart,
    rpZeroMultiplierApplied: false,
    criticalHitApplied: false,
    multiplier: 1,
    finalDamage: 0,
  };
}

/**
 * 依據角色暴擊率（0–100%）判定本次攻擊是否暴擊。
 */
export function rollCriticalHit(
  critRate: number | undefined,
  rng: () => number = Math.random,
): boolean {
  const clampedRate = Math.min(100, Math.max(0, critRate ?? 0));
  if (clampedRate <= 0) {
    return false;
  }
  if (clampedRate >= 100) {
    return true;
  }
  return rng() * 100 < clampedRate;
}

/**
 * 所有 HP 傷害的統一倍率出口（套用開始時 RP=0 倍率與暴擊倍率，並以 Math.ceil 無條件進位）。
 * 嚴格使用「本次指令開始時的 RP（rpAtStepStart）」，絕不讀取結算過程中被修改的 RP。
 */
export function applyRpZeroMultiplier(
  rawDamage: number,
  rpAtStepStart: number,
  config: BattleConfig,
  isCritical = false,
): DamageBreakdown {
  const sanitizedRaw = Math.max(0, rawDamage);
  if (sanitizedRaw === 0) {
    return createZeroDamageBreakdown(rpAtStepStart);
  }

  const isRpZeroAtStart = rpAtStepStart === 0;
  const rpMultiplier = isRpZeroAtStart ? config.damage.rpZeroDamageMultiplier : 1;
  const critMultiplier = isCritical ? config.damage.critDamageMultiplier : 1;
  const multiplier = rpMultiplier * critMultiplier;
  const finalDamage = Math.ceil(sanitizedRaw * multiplier);

  return {
    rawDamage: sanitizedRaw,
    rpAtStepStart,
    rpZeroMultiplierApplied: isRpZeroAtStart,
    criticalHitApplied: isCritical,
    multiplier,
    finalDamage,
  };
}

/**
 * 計算一般屬性攻擊的原始傷害：基礎傷害 + 通用攻擊力 + 對應屬性攻擊力。
 */
export function calculateNormalAttackRawDamage(
  attacker: Character,
  attribute: AttributeType,
  config: BattleConfig,
): number {
  const baseDamage = config.damage.baseAttackDamage[attribute];
  const elementalAtk = attacker.stats.elementalAtk[attribute];
  return Math.max(0, baseDamage + attacker.stats.generalAtk + elementalAtk);
}

/**
 * 計算破防（Defend vs Break）的原始傷害：
 * 破防成功時以「通用攻擊力 + 三屬性攻擊力」搭配設定倍率計算。
 */
export function calculateBreakRawDamage(attacker: Character, config: BattleConfig): number {
  const { generalAtk, elementalAtk } = attacker.stats;
  const totalAtk = generalAtk + elementalAtk.water + elementalAtk.fire + elementalAtk.earth;
  const raw = totalAtk * config.damage.defendVsBreakGeneralAtkMultiplier;
  return Math.max(0, Math.ceil(raw));
}

/**
 * 計算屬性攻擊的最終 HP 傷害（含開始時 RP=0 與暴擊倍率判定）。
 */
export function calculateAttackDamage(
  attacker: Character,
  defenderRpAtStepStart: number,
  attribute: AttributeType,
  config: BattleConfig,
  isCritical = false,
): DamageBreakdown {
  const rawDamage = calculateNormalAttackRawDamage(attacker, attribute, config);
  return applyRpZeroMultiplier(rawDamage, defenderRpAtStepStart, config, isCritical);
}

/**
 * 計算破防成功時的最終 HP 傷害（含開始時 RP=0 倍率判定）。
 */
export function calculateBreakDamage(
  attacker: Character,
  defenderRpAtStepStart: number,
  config: BattleConfig,
): DamageBreakdown {
  const rawDamage = calculateBreakRawDamage(attacker, config);
  return applyRpZeroMultiplier(rawDamage, defenderRpAtStepStart, config);
}
