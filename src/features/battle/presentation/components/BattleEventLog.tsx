import type { ReactNode } from 'react';

import type { BattleEvent, SkillEvaluationRecord } from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';
import { buildCommandClashNarrationLines } from '../utils/clash-narration.tsx';
import {
  BADGE_ACCENT_CLASS,
  BADGE_NEUTRAL_CLASS,
  BADGE_SUCCESS_CLASS,
  BADGE_WARN_CLASS,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  SKILL_COLOR_CLASS,
} from '../utils/ui-styles.ts';

interface BattleEventLogProps {
  readonly events: readonly BattleEvent[];
  readonly names: Readonly<Record<PlayerSide, string>>;
}

function SkillActivationCard({
  roundNumber,
  slotIndex,
  casterName,
  opponentName,
  evaluation,
}: {
  readonly roundNumber: number;
  readonly slotIndex: number;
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
    details.push(`對 ${opponentName} 造成 ${bonusDmg} 點招式傷害！`);
  }
  if (evaluation.mpConsumed > 0) {
    details.push(`消耗 ${evaluation.mpConsumed} MP`);
  }

  return (
    <div className={`rounded-lg border-2 p-3 ${SKILL_COLOR_CLASS}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={BADGE_NEUTRAL_CLASS}>第 {roundNumber} 回合</span>
        <span className="text-cmd-skill">
          【行動 {slotIndex + 1}】✦ {casterName} 成功發動【{evaluation.skillName}】！
        </span>
      </div>
      {details.length > 0 && (
        <div className="mt-1 text-xs font-medium text-amber-200">{details.join(' ')}</div>
      )}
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
    const narrationLines = buildCommandClashNarrationLines(event, names);

    // 若此步有成功發動的招式，獨立佔一格顯示（最新在最上方，故放於該步交鋒上方）
    for (const evaluation of dataB.skillEvaluations) {
      if (evaluation.triggered) {
        logItems.push(
          <SkillActivationCard
            key={`skill-${event.stepIndex}-b-${evaluation.reservationId}`}
            roundNumber={event.roundNumber}
            slotIndex={event.slotIndex}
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
            slotIndex={event.slotIndex}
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
          <span className={BADGE_ACCENT_CLASS}>第 {event.roundNumber} 回合</span>

          {event.outcomeAfterStep.status === 'winner' && (
            <span className={BADGE_SUCCESS_CLASS}>
              勝者：{names[event.outcomeAfterStep.winner]}
            </span>
          )}
          {event.outcomeAfterStep.status === 'undecided' && (
            <span className={BADGE_WARN_CLASS}>勝負未定（雙方同時 HP 歸零）</span>
          )}
        </div>

        <div className="mt-2 space-y-1 text-xs leading-relaxed text-fg-heading">
          {narrationLines.map((line, idx) => (
            <p
              key={`log-line-${event.stepIndex}-${idx}`}
              className={idx > 0 ? 'text-amber-200' : ''}
            >
              {line}
            </p>
          ))}
        </div>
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
