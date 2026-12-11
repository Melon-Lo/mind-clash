import type { BattleOutcome } from '../types/battle-event.ts';

/**
 * 獨立的戰鬥勝負判定器（對應規格第十二節）。
 *
 * 已確認規則：
 * - 一方 HP 歸零，另一方獲勝。
 * - 雙方在同一次指令結算後同時 HP 歸零時，勝負判定尚未定案，
 *   必須明確回傳 undecided，不得自行視為平手或任一方獲勝。
 */
export function resolveBattleOutcome(hpA: number, hpB: number): BattleOutcome {
  const aDefeated = hpA <= 0;
  const bDefeated = hpB <= 0;

  if (aDefeated && bDefeated) {
    return {
      status: 'undecided',
      reason: 'simultaneous_hp_zero',
    };
  }
  if (aDefeated) {
    return {
      status: 'winner',
      winner: 'playerB',
    };
  }
  if (bDefeated) {
    return {
      status: 'winner',
      winner: 'playerA',
    };
  }
  return {
    status: 'in_progress',
  };
}
