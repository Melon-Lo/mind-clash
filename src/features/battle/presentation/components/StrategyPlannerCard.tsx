import {
  createDefaultCommandSequence,
  findCandidateSkillPlacements,
  getRemainingCommandPool,
  previewPlanResources,
  type SkillPlacementInput,
} from '../../application/battle-planner.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattlePlan } from '../../domain/types/battle-plan.ts';
import type { FighterBattleState } from '../../domain/types/battle-state.ts';
import { COMMAND_TYPES, type CommandType } from '../../domain/types/command.ts';

interface StrategyPlannerCardProps {
  readonly label: string;
  readonly fighter: FighterBattleState;
  readonly commands: readonly CommandType[];
  readonly skillPlacements: readonly SkillPlacementInput[];
  readonly livePlan: BattlePlan;
  readonly config: BattleConfig;
  readonly disabled: boolean;
  readonly onCommandsChange: (nextCommands: readonly CommandType[]) => void;
  readonly onSkillsChange: (nextSkills: readonly SkillPlacementInput[]) => void;
}

export function StrategyPlannerCard({
  label,
  fighter,
  commands,
  skillPlacements,
  livePlan,
  config,
  disabled,
  onCommandsChange,
  onSkillsChange,
}: StrategyPlannerCardProps) {
  const remainingPool = getRemainingCommandPool(commands, config);
  const resourcePreview = previewPlanResources(
    commands,
    skillPlacements,
    fighter.mp.current,
    fighter.ep.current,
    config,
  );
  const candidates = findCandidateSkillPlacements(commands, config);

  const isSelectedSkill = (skillId: string, startSlot: number) =>
    skillPlacements.some((item) => item.skillId === skillId && item.startSlot === startSlot);

  const toggleSkillPlacement = (skillId: string, startSlot: number) => {
    if (isSelectedSkill(skillId, startSlot)) {
      onSkillsChange(
        skillPlacements.filter(
          (item) => !(item.skillId === skillId && item.startSlot === startSlot),
        ),
      );
      return;
    }
    onSkillsChange([...skillPlacements, { skillId, startSlot }]);
  };

  const addCommand = (cmd: CommandType) => {
    if (commands.length >= config.requiredCommandSlots) {
      return;
    }
    onCommandsChange([...commands, cmd]);
  };

  const removeCommandAt = (index: number) => {
    const nextCommands = commands.filter((_, idx) => idx !== index);
    onCommandsChange(nextCommands);
    onSkillsChange([]);
  };

  const moveCommand = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= commands.length) {
      return;
    }
    const next = [...commands];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    onCommandsChange(next);
    onSkillsChange([]);
  };

  const slotInSkill = (slotIdx: number) =>
    livePlan.skillReservations.some((res) => slotIdx >= res.startSlot && slotIdx <= res.endSlot);

  return (
    <div className="panel-card">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h3>{label} 謀略規劃</h3>
        <div className="row-actions">
          <span
            className={`badge ${
              commands.length === config.requiredCommandSlots ? 'badge-success' : 'badge-warn'
            }`}
          >
            已排 {commands.length} / {config.requiredCommandSlots} 格
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={disabled}
            onClick={() => {
              onCommandsChange(createDefaultCommandSequence(config));
              onSkillsChange([]);
            }}
          >
            自動填入
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={disabled || commands.length === 0}
            onClick={() => {
              onCommandsChange([]);
              onSkillsChange([]);
            }}
          >
            清空
          </button>
        </div>
      </div>

      <div className="resource-summary">
        <div className="resource-box">
          <div className="resource-box-title">MP（招式資源預留）</div>
          <div>
            目前: {resourcePreview.mp.current} | 預留: {resourcePreview.mp.reserved} | 可用:{' '}
            {resourcePreview.mp.available}
          </div>
        </div>
        <div className="resource-box">
          <div className="resource-box-title">EP（指令資源預留）</div>
          <div>
            目前: {resourcePreview.ep.current} | 預留: {resourcePreview.ep.reserved} | 可用:{' '}
            {resourcePreview.ep.available}
          </div>
        </div>
      </div>

      <div className="muted" style={{ marginBottom: 6 }}>
        指令庫（點擊加入排序；調整順序時將重設招式配置）：
      </div>
      <div className="pool-list">
        {COMMAND_TYPES.map((cmd) => {
          const def = config.commands[cmd];
          const remaining = remainingPool[cmd];
          const epCost = config.ep.commandCost[cmd];
          return (
            <button
              key={cmd}
              type="button"
              className="btn btn-sm"
              disabled={
                disabled || remaining <= 0 || commands.length >= config.requiredCommandSlots
              }
              onClick={() => addCommand(cmd)}
            >
              {cmd} {def.name}（餘 {remaining}/{config.commandPool[cmd]} | EP {epCost}）
            </button>
          );
        })}
      </div>

      <div className="muted" style={{ marginBottom: 6 }}>
        已安排指令順序（由左至右依序交鋒）：
      </div>
      <div className="slot-list">
        {commands.length === 0 && <span className="muted">尚未安排指令，請從上方指令庫點選。</span>}
        {commands.map((cmd, idx) => (
          <div key={`${cmd}-${idx}`} className={`slot-chip ${slotInSkill(idx) ? 'in-skill' : ''}`}>
            <span className="mono">
              #{idx + 1} {cmd}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={disabled || idx === 0}
              onClick={() => moveCommand(idx, -1)}
              title="往前移動"
            >
              ←
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={disabled || idx === commands.length - 1}
              onClick={() => moveCommand(idx, 1)}
              title="往後移動"
            >
              →
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={disabled}
              onClick={() => removeCommandAt(idx)}
              title="移除指令"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="muted" style={{ marginBottom: 6 }}>
        可配置的連續招式組合（一個指令只能參與一個招式）：
      </div>
      {candidates.length === 0 ? (
        <div className="muted">目前序列無符合招式組合的連續指令。</div>
      ) : (
        <div className="skill-candidate-list">
          {candidates.map((candidate) => {
            const checked = isSelectedSkill(candidate.skill.id, candidate.startSlot);
            return (
              <label
                key={`${candidate.skill.id}-${candidate.startSlot}`}
                className="skill-candidate-item"
              >
                <span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleSkillPlacement(candidate.skill.id, candidate.startSlot)}
                    style={{ marginRight: 8 }}
                  />
                  <strong>{candidate.skill.name}</strong>（槽位 #{candidate.startSlot + 1}–#
                  {candidate.endSlot + 1}：{candidate.skill.sequence.join(' + ')}）
                </span>
                <span className="mono">預留 MP: {candidate.skill.mpCost}</span>
              </label>
            );
          })}
        </div>
      )}

      {!livePlan.isValid && (
        <ul className="error-list">
          {livePlan.validationErrors.map((err, i) => (
            <li key={`${err.code}-${i}`}>{err.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
