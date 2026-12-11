import type { BattleEvent, FighterStepEventData } from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';
import type { CommandInteractionType } from '../../domain/types/command.ts';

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
    <div className="event-side-box">
      <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <strong>
          {label}：{data.commandType}
        </strong>
        <div className="row-actions">
          <span className={`badge ${data.commandSucceeded ? 'badge-success' : 'badge'}`}>
            {data.commandSucceeded ? '指令成功' : '指令未成功'}
          </span>
          {data.damageTaken.rpZeroMultiplierApplied && (
            <span className="badge badge-danger">RP=0 傷害倍率 ×{data.damageTaken.multiplier}</span>
          )}
          {data.triggeredSkill && <span className="badge badge-accent">觸發招式</span>}
        </div>
      </div>

      <div className="mono" style={{ marginBottom: 6 }}>
        HP 傷害: {data.damageTaken.finalDamage}
        {data.damageTaken.rawDamage !== data.damageTaken.finalDamage
          ? ` (原始 ${data.damageTaken.rawDamage} × ${data.damageTaken.multiplier})`
          : ''}{' '}
        | RP 變化: {formatSigned(data.rpDelta)} | EP 消耗: {data.epConsumed} / 回復:{' '}
        {data.epRecovered} | MP 扣除: {data.mpConsumed} / 釋放: {data.mpReleased}
      </div>

      <div className="mono muted">
        結算前 → 結算後：HP {data.before.hp} → {data.after.hp} ({formatSigned(data.hpDelta)}) | RP{' '}
        {data.before.rp} → {data.after.rp} ({formatSigned(data.rpDelta)}) | MP{' '}
        {data.before.mp.current}(預留 {data.before.mp.reserved}) → {data.after.mp.current}(預留{' '}
        {data.after.mp.reserved}) | EP {data.before.ep.current}(預留 {data.before.ep.reserved}) →{' '}
        {data.after.ep.current}(預留 {data.after.ep.reserved})
      </div>

      {data.skillEvaluations.length > 0 && (
        <div style={{ marginTop: 6 }}>
          {data.skillEvaluations.map((ev) => (
            <div key={ev.reservationId} className="muted">
              招式【{ev.skillName}】(#{ev.startSlot + 1}–#{ev.endSlot + 1})：
              {ev.triggered
                ? `成功發動（扣除 MP ${ev.mpConsumed}）`
                : `發動失敗（原因：${ev.failureReasons.join(', ')}；釋放預留 MP ${ev.mpReleased}）`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BattleEventLog({ events, names }: BattleEventLogProps) {
  if (events.length === 0) {
    return (
      <div className="panel-card">
        <h2>戰鬥紀錄</h2>
        <div className="muted">尚未進行任何指令交鋒結算。</div>
      </div>
    );
  }

  return (
    <div className="panel-card">
      <h2>戰鬥紀錄（共 {events.length} 筆結算事件）</h2>
      <div className="event-list">
        {events.map((event) => (
          <div className="event-card" key={event.stepIndex}>
            <div className="event-header">
              <div className="row-actions">
                <span className="badge badge-accent">
                  第 {event.roundNumber} 回合 · 槽位 #{event.slotIndex + 1}
                </span>
                <strong>{INTERACTION_LABELS[event.interactionType]}</strong>
                {event.attributeMatchupForPlayerA && (
                  <span className="badge">屬性對比 (A)：{event.attributeMatchupForPlayerA}</span>
                )}
              </div>
              <div>
                {event.outcomeAfterStep.status === 'in_progress' && (
                  <span className="badge">戰鬥進行中</span>
                )}
                {event.outcomeAfterStep.status === 'winner' && (
                  <span className="badge badge-success">
                    勝者：{names[event.outcomeAfterStep.winner]}
                  </span>
                )}
                {event.outcomeAfterStep.status === 'undecided' && (
                  <span className="badge badge-warn">勝負尚未定案（雙方同時 HP 歸零）</span>
                )}
              </div>
            </div>

            <div className="two-col-grid">
              <SideEventDetail label={names.playerA} data={event.fighters.playerA} />
              <SideEventDetail label={names.playerB} data={event.fighters.playerB} />
            </div>

            {(event.releasedReservationsOnBattleEnd.playerA.length > 0 ||
              event.releasedReservationsOnBattleEnd.playerB.length > 0) && (
              <div className="muted" style={{ marginTop: 8 }}>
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
