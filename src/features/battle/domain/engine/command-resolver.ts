import { resolveAttributeMatchup } from '../rules/attribute-rules.ts';
import { classifyCommandInteraction, getCommandDefinition } from '../rules/combat-rules.ts';
import type { BattleConfig } from '../types/battle-config.ts';
import type { DamageBreakdown } from '../types/battle-event.ts';
import type { AttributeType, Character, PlayerSide } from '../types/character.ts';
import type {
  AttributeMatchupResult,
  CommandInteractionType,
  CommandType,
} from '../types/command.ts';
import {
  calculateAttackDamage,
  calculateBreakDamage,
  createZeroDamageBreakdown,
  rollCriticalHit,
} from './damage-calculator.ts';

export interface CommandClashParticipant {
  readonly side: PlayerSide;
  readonly character: Character;
  readonly commandType: CommandType;
  readonly rpAtStepStart: number;
}

export interface CommandResolutionSideResult {
  readonly side: PlayerSide;
  readonly commandType: CommandType;
  readonly commandSucceeded: boolean;
  readonly attackSucceeded: boolean;
  readonly damageTaken: DamageBreakdown;
  /** 本次指令導致的 RP 增減意圖（正數為增加，負數為減少；實際下限於 0 由引擎套用） */
  readonly rpChange: number;
  readonly epRecovery: number;
}

export interface CommandResolutionResult {
  readonly interactionType: CommandInteractionType;
  readonly attributeMatchupForPlayerA: AttributeMatchupResult | null;
  readonly sides: Readonly<Record<PlayerSide, CommandResolutionSideResult>>;
}

function buildDefaultSideResult(participant: CommandClashParticipant): CommandResolutionSideResult {
  return {
    side: participant.side,
    commandType: participant.commandType,
    commandSucceeded: false,
    attackSucceeded: false,
    damageTaken: createZeroDamageBreakdown(participant.rpAtStepStart),
    rpChange: 0,
    epRecovery: 0,
  };
}

function getRequiredAttackAttribute(
  participant: CommandClashParticipant,
  config: BattleConfig,
): AttributeType {
  const attribute = getCommandDefinition(participant.commandType, config).attribute;
  if (!attribute) {
    throw new Error(`Attack command ${participant.commandType} is missing an attribute definition`);
  }
  return attribute;
}

function buildOutcomePair(
  winner: CommandResolutionSideResult,
  loser: CommandResolutionSideResult,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  return winner.side === 'playerA'
    ? { playerA: winner, playerB: loser }
    : { playerA: loser, playerB: winner };
}

function resolveSuccessfulAttackHit(
  attacker: CommandClashParticipant,
  defender: CommandClashParticipant,
  config: BattleConfig,
  rng: () => number,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  const attribute = getRequiredAttackAttribute(attacker, config);
  const isCritical = rollCriticalHit(attacker.character.stats.critRate, rng);
  const attackerResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(attacker),
    commandSucceeded: true,
    attackSucceeded: true,
    epRecovery: config.ep.attackSuccessRecovery,
  };
  const defenderResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(defender),
    damageTaken: calculateAttackDamage(
      attacker.character,
      defender.rpAtStepStart,
      attribute,
      config,
      isCritical,
    ),
  };
  return buildOutcomePair(attackerResult, defenderResult);
}

function resolveSameAttributeClash(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  attribute: AttributeType,
  config: BattleConfig,
  rng: () => number,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  const rpLoss = -config.rp.sameAttributeClashLoss;
  const aZeroAtStart = participantA.rpAtStepStart === 0;
  const bZeroAtStart = participantB.rpAtStepStart === 0;

  const damageToA = aZeroAtStart
    ? calculateAttackDamage(
        participantB.character,
        participantA.rpAtStepStart,
        attribute,
        config,
        rollCriticalHit(participantB.character.stats.critRate, rng),
      )
    : createZeroDamageBreakdown(participantA.rpAtStepStart);

  const damageToB = bZeroAtStart
    ? calculateAttackDamage(
        participantA.character,
        participantB.rpAtStepStart,
        attribute,
        config,
        rollCriticalHit(participantA.character.stats.critRate, rng),
      )
    : createZeroDamageBreakdown(participantB.rpAtStepStart);

  // 雙方只有「自己造成傷害且未受到傷害」的一方指令算成功：
  // - 雙方 RP > 0：雙方皆未造成傷害 -> 皆失敗
  // - 僅一方 RP === 0：另一方造成傷害且未受傷 -> 另一方成功，RP=0 方失敗
  // - 雙方皆 RP === 0：雙方皆受傷 -> 雙方皆失敗
  const aSucceeded = bZeroAtStart && !aZeroAtStart;
  const bSucceeded = aZeroAtStart && !bZeroAtStart;

  return {
    playerA: {
      side: participantA.side,
      commandType: participantA.commandType,
      commandSucceeded: aSucceeded,
      attackSucceeded: aSucceeded,
      damageTaken: damageToA,
      rpChange: rpLoss,
      epRecovery: aSucceeded ? config.ep.attackSuccessRecovery : 0,
    },
    playerB: {
      side: participantB.side,
      commandType: participantB.commandType,
      commandSucceeded: bSucceeded,
      attackSucceeded: bSucceeded,
      damageTaken: damageToB,
      rpChange: rpLoss,
      epRecovery: bSucceeded ? config.ep.attackSuccessRecovery : 0,
    },
  };
}

function resolveAttackVsAttack(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  config: BattleConfig,
  rng: () => number,
): {
  readonly attributeMatchupForPlayerA: AttributeMatchupResult;
  readonly sides: Readonly<Record<PlayerSide, CommandResolutionSideResult>>;
} {
  const attrA = getRequiredAttackAttribute(participantA, config);
  const attrB = getRequiredAttackAttribute(participantB, config);
  const matchup = resolveAttributeMatchup(attrA, attrB, config.attributeAdvantageMap);

  if (matchup === 'advantage') {
    return {
      attributeMatchupForPlayerA: matchup,
      sides: resolveSuccessfulAttackHit(participantA, participantB, config, rng),
    };
  }
  if (matchup === 'disadvantage') {
    return {
      attributeMatchupForPlayerA: matchup,
      sides: resolveSuccessfulAttackHit(participantB, participantA, config, rng),
    };
  }
  return {
    attributeMatchupForPlayerA: matchup,
    sides: resolveSameAttributeClash(participantA, participantB, attrA, config, rng),
  };
}

function orderByCategory(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  firstCategory: 'attack' | 'defend' | 'break',
  config: BattleConfig,
): readonly [CommandClashParticipant, CommandClashParticipant] {
  const categoryA = getCommandDefinition(participantA.commandType, config).category;
  return categoryA === firstCategory ? [participantA, participantB] : [participantB, participantA];
}

function resolveAttackVsDefend(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  config: BattleConfig,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  const [attacker, defender] = orderByCategory(participantA, participantB, 'attack', config);

  const attackerResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(attacker),
    rpChange: -config.rp.attackVsDefendAttackerLoss,
  };
  const defenderResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(defender),
    commandSucceeded: true,
    rpChange: config.rp.attackVsDefendDefenderGain,
  };
  return buildOutcomePair(attackerResult, defenderResult);
}

function resolveAttackVsBreak(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  config: BattleConfig,
  rng: () => number,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  const [attacker, breaker] = orderByCategory(participantA, participantB, 'attack', config);
  return resolveSuccessfulAttackHit(attacker, breaker, config, rng);
}

function resolveDefendVsBreak(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  config: BattleConfig,
): Readonly<Record<PlayerSide, CommandResolutionSideResult>> {
  const [defender, breaker] = orderByCategory(participantA, participantB, 'defend', config);

  const defenderResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(defender),
    damageTaken: calculateBreakDamage(breaker.character, defender.rpAtStepStart, config),
    rpChange: -config.rp.defendVsBreakDefenderLoss,
  };
  const breakerResult: CommandResolutionSideResult = {
    ...buildDefaultSideResult(breaker),
    commandSucceeded: true,
    epRecovery: config.ep.defendVsBreakGain,
  };
  return buildOutcomePair(breakerResult, defenderResult);
}

/**
 * 判定單一位置雙方指令的互動結果（純函式，不修改任何外部狀態）。
 */
export function resolveCommandClash(
  participantA: CommandClashParticipant,
  participantB: CommandClashParticipant,
  config: BattleConfig,
  rng: () => number = Math.random,
): CommandResolutionResult {
  const interactionType = classifyCommandInteraction(
    participantA.commandType,
    participantB.commandType,
    config,
  );

  switch (interactionType) {
    case 'attack_vs_attack': {
      const result = resolveAttackVsAttack(participantA, participantB, config, rng);
      return {
        interactionType,
        attributeMatchupForPlayerA: result.attributeMatchupForPlayerA,
        sides: result.sides,
      };
    }
    case 'attack_vs_defend':
      return {
        interactionType,
        attributeMatchupForPlayerA: null,
        sides: resolveAttackVsDefend(participantA, participantB, config),
      };
    case 'attack_vs_break':
      return {
        interactionType,
        attributeMatchupForPlayerA: null,
        sides: resolveAttackVsBreak(participantA, participantB, config, rng),
      };
    case 'defend_vs_break':
      return {
        interactionType,
        attributeMatchupForPlayerA: null,
        sides: resolveDefendVsBreak(participantA, participantB, config),
      };
    case 'defend_vs_defend':
    case 'break_vs_break':
      return {
        interactionType,
        attributeMatchupForPlayerA: null,
        sides: {
          playerA: buildDefaultSideResult(participantA),
          playerB: buildDefaultSideResult(participantB),
        },
      };
  }
}
