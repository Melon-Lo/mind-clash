import type { ReactNode } from 'react';

import { DEFAULT_COMMANDS } from '../../config/command-config.ts';
import type { BattleEvent, SkillEvaluationRecord } from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';
import {
  BADGE_ACCENT_CLASS,
  BADGE_NEUTRAL_CLASS,
  BADGE_SUCCESS_CLASS,
  BADGE_WARN_CLASS,
  COMMAND_COLOR_CLASSES,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  SKILL_COLOR_CLASS,
} from '../utils/ui-styles.ts';

interface BattleEventLogProps {
  readonly events: readonly BattleEvent[];
  readonly names: Readonly<Record<PlayerSide, string>>;
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function buildClashResultParts(
  event: BattleEvent,
  names: Readonly<Record<PlayerSide, string>>,
): readonly string[] {
  const dataA = event.fighters.playerA;
  const dataB = event.fighters.playerB;
  const parts: string[] = [];

  if (dataB.damageTaken.finalDamage > 0) {
    const mult = dataB.damageTaken.rpZeroMultiplierApplied
      ? `（RP=0 ×${dataB.damageTaken.multiplier}）`
      : '';
    parts.push(
      `${names.playerA} 對 ${names.playerB} 造成 ${dataB.damageTaken.finalDamage} HP 傷害${mult}`,
    );
  }

  if (dataA.damageTaken.finalDamage > 0) {
    const mult = dataA.damageTaken.rpZeroMultiplierApplied
      ? `（RP=0 ×${dataA.damageTaken.multiplier}）`
      : '';
    parts.push(
      `${names.playerB} 對 ${names.playerA} 造成 ${dataA.damageTaken.finalDamage} HP 傷害${mult}`,
    );
  }

  if (dataA.rpDelta !== 0) {
    parts.push(`${names.playerA} RP ${formatSigned(dataA.rpDelta)}`);
  }
  if (dataB.rpDelta !== 0) {
    parts.push(`${names.playerB} RP ${formatSigned(dataB.rpDelta)}`);
  }
  if (dataA.epDelta !== 0) {
    parts.push(`${names.playerA} EP ${formatSigned(dataA.epDelta)}`);
  }
  if (dataB.epDelta !== 0) {
    parts.push(`${names.playerB} EP ${formatSigned(dataB.epDelta)}`);
  }

  if (parts.length === 0) {
    parts.push('無事發生');
  }

  return parts;
}

function SkillActivationCard({
  roundNumber,
  casterName,
  opponentName,
  evaluation,
}: {
  readonly roundNumber: number;
  readonly casterName: string;
  readonly opponentName: string;
  readonly evaluation: SkillEvaluationRecord;
}) {
  const bonusDmg = evaluation.appliedEffects.reduce(
    (sum, eff) => (eff.type === 'bonus_damage' ? sum + eff.amount : sum),
    0,
  );

  const details: string[] = [];
  if (bonusDmg > 0) {
    details.push(`對 ${opponentName} 額外造成 ${bonusDmg} HP 傷害`);
  }
  if (evaluation.mpConsumed > 0) {
    details.push(`消耗 ${evaluation.mpConsumed} MP`);
  }

  return (
    <div className={`rounded-lg border-2 p-3 ${SKILL_COLOR_CLASS}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={BADGE_NEUTRAL_CLASS}>第 {roundNumber} 回合</span>
          <span className="font-bold text-cmd-skill">✦ 招式發動</span>
          <strong className="text-fg-heading">
            {casterName} 發動【{evaluation.skillName}】
          </strong>
        </div>
        {details.length > 0 && (
          <div className="text-xs font-medium text-fg-heading">{details.join('，')}</div>
        )}
      </div>
    </div>
  );
}

export function BattleEventLog({ events, names }: BattleEventLogProps) {
  if (events.length === 0) {
    return (
      <div className={PANEL_CARD_CLASS}>
        <h2 className={PANEL_TITLE_CLASS}>戰鬥紀錄</h2>
        <div className={MUTED_TEXT_CLASS}>尚未進行任何指令交鋒結算。</div>
      </div>
    );
  }

  const reversedEvents = [...events].reverse();
  const logItems: ReactNode[] = [];

  for (const event of reversedEvents) {
    const dataA = event.fighters.playerA;
    const dataB = event.fighters.playerB;
    const cmdNameA = DEFAULT_COMMANDS[dataA.commandType].name;
    const cmdNameB = DEFAULT_COMMANDS[dataB.commandType].name;
    const resultParts = buildClashResultParts(event, names);

    // 若此步有成功發動的招式，獨立佔一格顯示（最新在最上方，故放於該步交鋒上方）
    for (const evaluation of dataB.skillEvaluations) {
      if (evaluation.triggered) {
        logItems.push(
          <SkillActivationCard
            key={`skill-${event.stepIndex}-b-${evaluation.reservationId}`}
            roundNumber={event.roundNumber}
            casterName={names.playerB}
            opponentName={names.playerA}
            evaluation={evaluation}
          />,
        );
      }
    }
    for (const evaluation of dataA.skillEvaluations) {
      if (evaluation.triggered) {
        logItems.push(
          <SkillActivationCard
            key={`skill-${event.stepIndex}-a-${evaluation.reservationId}`}
            roundNumber={event.roundNumber}
            casterName={names.playerA}
            opponentName={names.playerB}
            evaluation={evaluation}
          />,
        );
      }
    }

    logItems.push(
      <div
        className="rounded-lg border border-border bg-code-bg p-3"
        key={`step-${event.stepIndex}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={BADGE_ACCENT_CLASS}>
              第 {event.roundNumber} 回合 · 槽位 #{event.slotIndex + 1}
            </span>
            <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-fg-heading">
              <span>{names.playerA}</span>
              <span
                className={`inline-block rounded border px-1.5 py-0.5 font-mono text-xs font-semibold ${COMMAND_COLOR_CLASSES[dataA.commandType]}`}
              >
                {dataA.commandType} {cmdNameA}
              </span>
              <span className={MUTED_TEXT_CLASS}>vs</span>
              <span>{names.playerB}</span>
              <span
                className={`inline-block rounded border px-1.5 py-0.5 font-mono text-xs font-semibold ${COMMAND_COLOR_CLASSES[dataB.commandType]}`}
              >
                {dataB.commandType} {cmdNameB}
              </span>
            </span>
          </div>

          {event.outcomeAfterStep.status === 'winner' && (
            <span className={BADGE_SUCCESS_CLASS}>
              勝者：{names[event.outcomeAfterStep.winner]}
            </span>
          )}
          {event.outcomeAfterStep.status === 'undecided' && (
            <span className={BADGE_WARN_CLASS}>勝負尚未定案（雙方同時 HP 歸零）</span>
          )}
        </div>

        <div className="mt-2 text-xs text-fg-heading">{resultParts.join('、')}</div>
      </div>,
    );
  }

  return (
    <div className={PANEL_CARD_CLASS}>
      <h2 className={PANEL_TITLE_CLASS}>戰鬥紀錄（最新在最上方）</h2>
      <div className="flex flex-col gap-2.5">{logItems}</div>
    </div>
  );
}
