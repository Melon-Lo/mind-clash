import type { BattleEvent, FighterStepEventData } from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';
import type { CommandInteractionType } from '../../domain/types/command.ts';
import {
  BADGE_ACCENT_CLASS,
  BADGE_DANGER_CLASS,
  BADGE_NEUTRAL_CLASS,
  BADGE_SUCCESS_CLASS,
  BADGE_WARN_CLASS,
  COMMAND_COLOR_CLASSES,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  TWO_COL_GRID_CLASS,
} from '../utils/ui-styles.ts';

interface BattleEventLogProps {
  readonly events: readonly BattleEvent[];
  readonly names: Readonly<Record<PlayerSide, string>>;
}

const INTERACTION_LABELS: Readonly<Record<CommandInteractionType, string>> = {
  attack_vs_attack: 'Attack vs Attack',
  attack_vs_defend: 'Attack vs Defend',
  attack_vs_break: 'Attack vs Break',
  defend_vs_defend: 'Defend vs Defend',
  defend_vs_break: 'Defend vs Break',
  break_vs_break: 'Break vs Break',
};

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function SideEventDetail({
  label,
  data,
}: {
  readonly label: string;
  readonly data: FighterStepEventData;
}) {
  return (
    <div className="rounded-md border border-border bg-bg p-2.5 text-xs">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-1.5 text-fg-heading">
          <span>{label}：</span>
          <span
            className={`inline-block rounded border px-1.5 py-0.5 font-mono text-xs font-semibold ${COMMAND_COLOR_CLASSES[data.commandType]}`}
          >
            {data.commandType}
          </span>
        </strong>
        <div className="flex flex-wrap items-center gap-2">
          <span className={data.commandSucceeded ? BADGE_SUCCESS_CLASS : BADGE_NEUTRAL_CLASS}>
            {data.commandSucceeded ? '指令成功' : '指令未成功'}
          </span>
          {data.damageTaken.rpZeroMultiplierApplied && (
            <span className={BADGE_DANGER_CLASS}>RP=0 傷害倍率 ×{data.damageTaken.multiplier}</span>
          )}
          {data.triggeredSkill && <span className={BADGE_ACCENT_CLASS}>觸發招式</span>}
        </div>
      </div>

      <div className="mb-1.5 font-mono text-fg-heading">
        HP 傷害: {data.damageTaken.finalDamage}
        {data.damageTaken.rawDamage !== data.damageTaken.finalDamage
          ? ` (原始 ${data.damageTaken.rawDamage} × ${data.damageTaken.multiplier})`
          : ''}{' '}
        | RP 變化: {formatSigned(data.rpDelta)} | EP 消耗: {data.epConsumed} / 回復:{' '}
        {data.epRecovered} | MP 扣除: {data.mpConsumed} / 釋放: {data.mpReleased}
      </div>

      <div className={`font-mono ${MUTED_TEXT_CLASS}`}>
        結算前 → 結算後：HP {data.before.hp} → {data.after.hp} ({formatSigned(data.hpDelta)}) | RP{' '}
        {data.before.rp} → {data.after.rp} ({formatSigned(data.rpDelta)}) | MP{' '}
        {data.before.mp.current}(預留 {data.before.mp.reserved}) → {data.after.mp.current}(預留{' '}
        {data.after.mp.reserved}) | EP {data.before.ep.current}(預留 {data.before.ep.reserved}) →{' '}
        {data.after.ep.current}(預留 {data.after.ep.reserved})
      </div>

      {data.skillEvaluations.length > 0 && (
        <div className="mt-1.5">
          {data.skillEvaluations.map((ev) => {
            const bonusDmg = ev.appliedEffects.reduce(
              (sum, eff) => (eff.type === 'bonus_damage' ? sum + eff.amount : sum),
              0,
            );
            return (
              <div key={ev.reservationId} className={MUTED_TEXT_CLASS}>
                招式【{ev.skillName}】(#{ev.startSlot + 1}–#{ev.endSlot + 1})：
                {ev.triggered
                  ? `成功發動（扣除 MP ${ev.mpConsumed}${
                      bonusDmg > 0 ? `；額外造成對手 ${bonusDmg} 傷害` : ''
                    }）`
                  : `發動失敗（原因：${ev.failureReasons.join(', ')}；釋放預留 MP ${ev.mpReleased}）`}
              </div>
            );
          })}
        </div>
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

  return (
    <div className={PANEL_CARD_CLASS}>
      <h2 className={PANEL_TITLE_CLASS}>戰鬥紀錄（共 {events.length} 筆結算事件）</h2>
      <div className="flex flex-col gap-3">
        {events.map((event) => (
          <div className="rounded-lg border border-border bg-code-bg p-3" key={event.stepIndex}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={BADGE_ACCENT_CLASS}>
                  第 {event.roundNumber} 回合 · 槽位 #{event.slotIndex + 1}
                </span>
                <strong className="text-fg-heading">
                  {INTERACTION_LABELS[event.interactionType]}
                </strong>
                {event.attributeMatchupForPlayerA && (
                  <span className={BADGE_NEUTRAL_CLASS}>
                    屬性對比 (A)：{event.attributeMatchupForPlayerA}
                  </span>
                )}
              </div>
              <div>
                {event.outcomeAfterStep.status === 'in_progress' && (
                  <span className={BADGE_NEUTRAL_CLASS}>戰鬥進行中</span>
                )}
                {event.outcomeAfterStep.status === 'winner' && (
                  <span className={BADGE_SUCCESS_CLASS}>
                    勝者：{names[event.outcomeAfterStep.winner]}
                  </span>
                )}
                {event.outcomeAfterStep.status === 'undecided' && (
                  <span className={BADGE_WARN_CLASS}>勝負尚未定案（雙方同時 HP 歸零）</span>
                )}
              </div>
            </div>

            <div className={TWO_COL_GRID_CLASS}>
              <SideEventDetail label={names.playerA} data={event.fighters.playerA} />
              <SideEventDetail label={names.playerB} data={event.fighters.playerB} />
            </div>

            {(event.releasedReservationsOnBattleEnd.playerA.length > 0 ||
              event.releasedReservationsOnBattleEnd.playerB.length > 0) && (
              <div className={`mt-2 ${MUTED_TEXT_CLASS}`}>
                戰鬥或回合結束釋放剩餘預留資源：A 釋放{' '}
                {event.releasedReservationsOnBattleEnd.playerA.length} 筆 / B 釋放{' '}
                {event.releasedReservationsOnBattleEnd.playerB.length} 筆
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
