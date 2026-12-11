import type { AttributeAdvantageMap } from '../types/battle-config.ts';
import type { AttributeType } from '../types/character.ts';
import type { AttributeMatchupResult } from '../types/command.ts';

/**
 * 判斷 attackerAttribute 是否剋制 defenderAttribute。
 * 完全依據傳入的 AttributeAdvantageMap 判定，未來新增屬性時不需修改此函式。
 */
export function doesAttributeBeat(
  attackerAttribute: AttributeType,
  defenderAttribute: AttributeType,
  advantageMap: AttributeAdvantageMap,
): boolean {
  return advantageMap[attackerAttribute] === defenderAttribute;
}

/**
 * 計算己方屬性對敵方屬性的相剋結果。
 */
export function resolveAttributeMatchup(
  selfAttribute: AttributeType,
  opponentAttribute: AttributeType,
  advantageMap: AttributeAdvantageMap,
): AttributeMatchupResult {
  if (selfAttribute === opponentAttribute) {
    return 'same';
  }
  if (doesAttributeBeat(selfAttribute, opponentAttribute, advantageMap)) {
    return 'advantage';
  }
  if (doesAttributeBeat(opponentAttribute, selfAttribute, advantageMap)) {
    return 'disadvantage';
  }
  return 'same';
}
