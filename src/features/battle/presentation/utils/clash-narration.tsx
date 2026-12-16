import type { ReactNode } from 'react';

import type {
  BattleEvent,
  FighterStepEventData,
  SkillEvaluationRecord,
} from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';
import { CommandBadge } from '../components/CommandBadge.tsx';

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function buildFighterResourceDeltaText(
  fighterName: string,
  data: FighterStepEventData,
): string | null {
  const changes: string[] = [];
  if (data.rpDelta !== 0) {
    changes.push(`RP ${formatSigned(data.rpDelta)}`);
  }
  if (data.epDelta !== 0) {
    changes.push(`EP ${formatSigned(data.epDelta)}`);
  }
  if (data.mpDelta !== 0) {
    changes.push(`MP ${formatSigned(data.mpDelta)}`);
  }
  if (changes.length === 0) {
    return null;
  }
  return `${fighterName} ${changes.join('、')}`;
}

export function sumTriggeredSkillBonusDamage(
  evaluations: readonly SkillEvaluationRecord[],
): number {
  return evaluations
    .filter((s) => s.triggered)
    .reduce(
      (sum, s) =>
        sum +
        s.appliedEffects.reduce(
          (efSum, ef) => (ef.type === 'bonus_damage' ? efSum + ef.amount : efSum),
          0,
        ),
      0,
    );
}

/**
 * 依據單筆交鋒事件產生與交鋒階段相同的說明文字（含指令 Icon 與顏色徽章）。
 */
export function buildCommandClashNarrationLines(
  event: BattleEvent,
  names: Readonly<Record<PlayerSide, string>>,
): readonly ReactNode[] {
  const stepPrefix = `【行動 ${event.slotIndex + 1}】`;
  const a = event.fighters.playerA;
  const b = event.fighters.playerB;

  const commandDamageToEnemy = b.damageTaken.finalDamage;
  const commandDamageToPlayer = a.damageTaken.finalDamage;

  const isBreakHit = event.interactionType === 'defend_vs_break';
  const formatHitSuffix = (rpZeroApplied: boolean, criticalHitApplied: boolean): string => {
    const tags: string[] = [];
    if (isBreakHit) tags.push('破防加成');
    if (criticalHitApplied) tags.push('暴擊 ×1.5');
    if (rpZeroApplied) tags.push('虛弱 ×1.5');
    return tags.length > 0 ? `（${tags.join('、')}！）` : '。';
  };

  let mainLine: ReactNode;
  if (commandDamageToEnemy > 0 && commandDamageToPlayer > 0) {
    mainLine = (
      <>
        {stepPrefix}雙方互擊！{names.playerA}
        <CommandBadge commandType={a.commandType} /> 造成 {commandDamageToEnemy} 傷
        {b.damageTaken.criticalHitApplied ? '（暴擊）' : ''}，{names.playerB}
        <CommandBadge commandType={b.commandType} /> 造成 {commandDamageToPlayer} 傷
        {a.damageTaken.criticalHitApplied ? '（暴擊）' : ''}。
      </>
    );
  } else if (commandDamageToEnemy > 0) {
    mainLine = (
      <>
        {stepPrefix}
        {names.playerA}
        <CommandBadge commandType={a.commandType} /> 擊中 {names.playerB}
        <CommandBadge commandType={b.commandType} />
        ，造成 {commandDamageToEnemy} 傷害
        {formatHitSuffix(b.damageTaken.rpZeroMultiplierApplied, b.damageTaken.criticalHitApplied)}
      </>
    );
  } else if (commandDamageToPlayer > 0) {
    mainLine = (
      <>
        {stepPrefix}
        {names.playerB}
        <CommandBadge commandType={b.commandType} /> 擊中 {names.playerA}
        <CommandBadge commandType={a.commandType} />
        ，造成 {commandDamageToPlayer} 傷害
        {formatHitSuffix(a.damageTaken.rpZeroMultiplierApplied, a.damageTaken.criticalHitApplied)}
      </>
    );
  } else if (a.commandType === 'D' && a.commandSucceeded) {
    mainLine = (
      <>
        {stepPrefix}
        {names.playerA} 防禦成功，擋下 {names.playerB}
        <CommandBadge commandType={b.commandType} />！
      </>
    );
  } else if (b.commandType === 'D' && b.commandSucceeded) {
    mainLine = (
      <>
        {stepPrefix}
        {names.playerB} 防禦成功，擋下 {names.playerA}
        <CommandBadge commandType={a.commandType} />！
      </>
    );
  } else {
    mainLine = (
      <>
        {stepPrefix}雙方 <CommandBadge commandType={b.commandType} /> 對{' '}
        <CommandBadge commandType={a.commandType} /> 勢均力敵，未造成傷害。
      </>
    );
  }

  const resourceParts = [
    buildFighterResourceDeltaText(names.playerA, a),
    buildFighterResourceDeltaText(names.playerB, b),
  ].filter((part): part is string => part !== null);

  const resourceLines: ReactNode[] =
    resourceParts.length > 0 ? [`資源變動：${resourceParts.join('｜')}`] : [];

  const triggeredSupportLines: ReactNode[] = [
    ...a.skillEvaluations
      .filter((s) => s.triggered)
      .flatMap((s) =>
        s.appliedEffects.flatMap((ef) => {
          if (ef.type === 'restore_hp')
            return [`✦ ${names.playerA} 發動【${s.skillName}】，HP +${ef.amount}！`];
          if (ef.type === 'restore_rp')
            return [`✦ ${names.playerA} 發動【${s.skillName}】，RP +${ef.amount}！`];
          if (ef.type === 'restore_ep')
            return [`✦ ${names.playerA} 發動【${s.skillName}】，EP +${ef.amount}！`];
          if (ef.type === 'restore_mp')
            return [`✦ ${names.playerA} 發動【${s.skillName}】，MP +${ef.amount}！`];
          if (ef.type === 'grant_mind_eye')
            return [`✦ ${names.playerA} 發動【${s.skillName}】，進入心眼狀態！`];
          return [];
        }),
      ),
    ...b.skillEvaluations
      .filter((s) => s.triggered)
      .flatMap((s) =>
        s.appliedEffects.flatMap((ef) => {
          if (ef.type === 'restore_hp')
            return [`✦ ${names.playerB} 發動【${s.skillName}】，HP +${ef.amount}！`];
          if (ef.type === 'restore_rp')
            return [`✦ ${names.playerB} 發動【${s.skillName}】，RP +${ef.amount}！`];
          if (ef.type === 'restore_ep')
            return [`✦ ${names.playerB} 發動【${s.skillName}】，EP +${ef.amount}！`];
          if (ef.type === 'restore_mp')
            return [`✦ ${names.playerB} 發動【${s.skillName}】，MP +${ef.amount}！`];
          if (ef.type === 'grant_mind_eye')
            return [`✦ ${names.playerB} 發動【${s.skillName}】，進入心眼狀態！`];
          return [];
        }),
      ),
  ];

  const interruptedLines: ReactNode[] = [
    ...a.skillEvaluations
      .filter((s) => !s.triggered)
      .map((s) => `⚠ ${names.playerA} 的【${s.skillName}】被打斷！`),
    ...b.skillEvaluations
      .filter((s) => !s.triggered)
      .map((s) => `⚠ ${names.playerB} 的【${s.skillName}】被打斷！`),
  ];

  return [mainLine, ...resourceLines, ...triggeredSupportLines, ...interruptedLines];
}
