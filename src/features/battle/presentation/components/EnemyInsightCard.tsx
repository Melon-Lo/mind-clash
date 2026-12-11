import type { EnemyIntelView } from '../../application/enemy-intel.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import {
  BADGE_ACCENT_CLASS,
  COMMAND_COLOR_CLASSES,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  SKILL_COLOR_CLASS,
} from '../utils/ui-styles.ts';

interface EnemyInsightCardProps {
  readonly enemyName: string;
  readonly insight: number;
  readonly intel: EnemyIntelView;
  readonly config: BattleConfig;
}

export function EnemyInsightCard({ enemyName, insight, intel, config }: EnemyInsightCardProps) {
  const clampedInsight = Math.min(10, Math.max(0, Math.round(insight)));
  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={PANEL_TITLE_CLASS}>{enemyName} 情資偵測</h3>
        <span className={BADGE_ACCENT_CLASS}>
          猜招能力：{clampedInsight}（揭露 {clampedInsight * 10}%）
        </span>
      </div>

      <div className={`mb-1.5 ${MUTED_TEXT_CLASS}`}>
        敵方本回合指令選擇（已預先排定，依猜招能力顯示部分槽位）：
      </div>
      <div className="mb-4 flex min-h-[82px] flex-nowrap items-stretch gap-2 overflow-x-auto rounded-xl border-2 border-dashed border-border bg-code-bg p-2.5">
        {intel.slots.map((cmd, idx) =>
          cmd ? (
            <div
              key={`intel-slot-${idx}`}
              className={`flex w-[76px] shrink-0 flex-col justify-center rounded-lg border-2 p-2 text-center ${COMMAND_COLOR_CLASSES[cmd]}`}
            >
              <div className="font-mono text-base leading-tight font-bold">{cmd}</div>
              <div className="truncate text-[11px] font-medium opacity-90">
                {config.commands[cmd].name}
              </div>
            </div>
          ) : (
            <div
              key={`intel-slot-${idx}`}
              className="flex w-[76px] shrink-0 flex-col items-center justify-center rounded-lg border-2 border-dashed border-border/80 bg-bg/60 p-2 text-center text-fg/70"
            >
              <span className="font-mono text-base font-bold">?</span>
              <span className="text-[11px]">未知</span>
            </div>
          ),
        )}
      </div>

      <div className={`mb-1.5 ${MUTED_TEXT_CLASS}`}>擁有的指令：</div>
      <div className="mb-3 flex flex-wrap gap-2">
        {intel.poolEntries.map((entry, idx) => {
          if (entry.kind === 'full') {
            return (
              <span
                key={`pool-full-${entry.commandType}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold ${COMMAND_COLOR_CLASSES[entry.commandType]}`}
              >
                {entry.commandType} × {entry.count}
              </span>
            );
          }
          if (entry.kind === 'type_only') {
            return (
              <span
                key={`pool-partial-${entry.commandType}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold ${COMMAND_COLOR_CLASSES[entry.commandType]}`}
              >
                {entry.commandType} × ?
              </span>
            );
          }
          return (
            <span
              key={`pool-hidden-${idx}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-code-bg px-2.5 py-1 font-mono text-xs font-semibold text-fg"
            >
              ? × ?
            </span>
          );
        })}
      </div>

      <div className={`mb-1.5 ${MUTED_TEXT_CLASS}`}>擁有招式：</div>
      <div className="flex flex-wrap gap-2">
        {intel.skills.map((entry, idx) =>
          entry.revealed ? (
            <span
              key={`skill-revealed-${entry.skill.id}`}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${SKILL_COLOR_CLASS}`}
            >
              <span className="text-cmd-skill">✦ {entry.skill.name}</span>
              <span className="inline-flex items-center gap-1">
                {entry.skill.sequence.map((seqCmd, seqIdx) => (
                  <span
                    key={`${entry.skill.id}-${seqIdx}`}
                    className={`rounded border px-1 font-mono text-[11px] font-bold ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                  >
                    {seqCmd}
                  </span>
                ))}
              </span>
            </span>
          ) : (
            <span
              key={`skill-hidden-${idx}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-code-bg px-2.5 py-1 font-mono text-xs font-semibold text-fg"
            >
              ???（???）
            </span>
          ),
        )}
      </div>
    </div>
  );
}
