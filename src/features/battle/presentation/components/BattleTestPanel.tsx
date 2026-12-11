import { useState } from 'react';

import {
  initializeBattle,
  resetBattle,
  runClashToRoundEnd,
  stepClash,
  submitBattlePlans,
  updateBattleConfigInStrategy,
  updateCharacterInStrategy,
} from '../../application/battle-controller.ts';
import {
  buildBattlePlan,
  createDefaultCommandSequence,
  type SkillPlacementInput,
} from '../../application/battle-planner.ts';
import { DEFAULT_BATTLE_CONFIG, DEFAULT_TEST_CHARACTERS } from '../../config/battle-config.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattleState, FighterBattleState } from '../../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../../domain/types/character.ts';
import type { CommandType } from '../../domain/types/command.ts';
import { BattleConfigEditor } from './BattleConfigEditor.tsx';
import { BattleEventLog } from './BattleEventLog.tsx';
import { CharacterStatsEditor } from './CharacterStatsEditor.tsx';
import { StrategyPlannerCard } from './StrategyPlannerCard.tsx';

function FighterStatusSummary({
  fighter,
  currentSlotIndex,
  phase,
}: {
  readonly fighter: FighterBattleState;
  readonly currentSlotIndex: number;
  readonly phase: BattleState['phase'];
}) {
  return (
    <div className="panel-card">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h3>{fighter.character.name} 目前狀態</h3>
        {fighter.rp === 0 && <span className="badge badge-danger">RP 歸零（後續受傷 ×1.5）</span>}
      </div>

      <div className="status-bar">
        <div className="stat-pill">
          HP: <strong>{fighter.hp}</strong>
        </div>
        <div className="stat-pill">
          RP: <strong>{fighter.rp}</strong>
        </div>
        <div className="stat-pill">
          MP: {fighter.mp.current} (預留 {fighter.mp.reserved} / 可用 {fighter.mp.available})
        </div>
        <div className="stat-pill">
          EP: {fighter.ep.current} (預留 {fighter.ep.reserved} / 可用 {fighter.ep.available})
        </div>
      </div>

      {fighter.plan && (
        <div style={{ marginTop: 12 }}>
          <div className="muted" style={{ marginBottom: 6 }}>
            已鎖定指令序列：
          </div>
          <div className="slot-list">
            {fighter.plan.commands.map((cmd) => (
              <span
                key={cmd.slotIndex}
                className={`slot-chip mono ${cmd.isUsedBySkill ? 'in-skill' : ''} ${
                  phase === 'clash' && cmd.slotIndex === currentSlotIndex ? 'current-slot' : ''
                }`}
              >
                #{cmd.slotIndex + 1} {cmd.commandType}
              </span>
            ))}
          </div>

          {fighter.plan.skillReservations.length > 0 && (
            <div className="skill-candidate-list">
              {fighter.plan.skillReservations.map((res) => (
                <div className="skill-candidate-item" key={res.id}>
                  <span>
                    招式 <strong>{res.skillId}</strong> (#{res.startSlot + 1}–#
                    {res.endSlot + 1})
                  </span>
                  <span className="badge">{res.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function BattleTestPanel() {
  const [battleState, setBattleState] = useState<BattleState>(() =>
    initializeBattle(DEFAULT_TEST_CHARACTERS, DEFAULT_BATTLE_CONFIG),
  );
  const [commandsA, setCommandsA] = useState<readonly CommandType[]>(() =>
    createDefaultCommandSequence(DEFAULT_BATTLE_CONFIG),
  );
  const [commandsB, setCommandsB] = useState<readonly CommandType[]>(() =>
    createDefaultCommandSequence(DEFAULT_BATTLE_CONFIG),
  );
  const [skillsA, setSkillsA] = useState<readonly SkillPlacementInput[]>([]);
  const [skillsB, setSkillsB] = useState<readonly SkillPlacementInput[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const canEditBaseStats = battleState.phase === 'strategy' && battleState.roundNumber === 1;

  const previewPlanA = buildBattlePlan({
    commands: commandsA,
    skillPlacements: skillsA,
    availableMp: battleState.fighters.playerA.mp.available,
    availableEp: battleState.fighters.playerA.ep.available,
    config: battleState.config,
    reservationIdPrefix: 'preview-a',
  });
  const previewPlanB = buildBattlePlan({
    commands: commandsB,
    skillPlacements: skillsB,
    availableMp: battleState.fighters.playerB.mp.available,
    availableEp: battleState.fighters.playerB.ep.available,
    config: battleState.config,
    reservationIdPrefix: 'preview-b',
  });
  const isPlanValidForSubmission =
    battleState.phase === 'strategy' && previewPlanA.isValid && previewPlanB.isValid;

  const handleCharacterChange = (side: PlayerSide, nextChar: Character) => {
    setBattleState((prev) => updateCharacterInStrategy(prev, side, nextChar));
  };

  const handleConfigChange = (nextConfig: BattleConfig) => {
    setBattleState((prev) => updateBattleConfigInStrategy(prev, nextConfig));
    setSubmitError(null);
  };

  const handleStartClash = () => {
    const result = submitBattlePlans(battleState, {
      playerA: { commands: commandsA, skillPlacements: skillsA },
      playerB: { commands: commandsB, skillPlacements: skillsB },
    });

    if (!result.ok) {
      const msgA = result.errors.playerA.map((e) => e.message).join('、');
      const msgB = result.errors.playerB.map((e) => e.message).join('、');
      setSubmitError(
        [msgA ? `Player A: ${msgA}` : '', msgB ? `Player B: ${msgB}` : '']
          .filter(Boolean)
          .join(' | '),
      );
      return;
    }

    setSubmitError(null);
    setBattleState(result.state);
  };

  const handleStepClash = () => {
    const res = stepClash(battleState);
    setBattleState(res.state);
    if (res.state.phase === 'strategy') {
      setSkillsA([]);
      setSkillsB([]);
    }
  };

  const handleRunRoundEnd = () => {
    const res = runClashToRoundEnd(battleState);
    setBattleState(res.state);
    if (res.state.phase === 'strategy') {
      setSkillsA([]);
      setSkillsB([]);
    }
  };

  const handleReset = () => {
    const currentCharacters: Readonly<Record<PlayerSide, Character>> = {
      playerA: battleState.fighters.playerA.character,
      playerB: battleState.fighters.playerB.character,
    };
    const nextState = resetBattle(currentCharacters, battleState.config);
    setBattleState(nextState);
    setCommandsA(createDefaultCommandSequence(nextState.config));
    setCommandsB(createDefaultCommandSequence(nextState.config));
    setSkillsA([]);
    setSkillsB([]);
    setSubmitError(null);
  };

  const handleResetAllDefaults = () => {
    const nextState = resetBattle(DEFAULT_TEST_CHARACTERS, DEFAULT_BATTLE_CONFIG);
    setBattleState(nextState);
    setCommandsA(createDefaultCommandSequence(nextState.config));
    setCommandsB(createDefaultCommandSequence(nextState.config));
    setSkillsA([]);
    setSkillsB([]);
    setSubmitError(null);
  };

  const names: Readonly<Record<PlayerSide, string>> = {
    playerA: battleState.fighters.playerA.character.name,
    playerB: battleState.fighters.playerB.character.name,
  };

  return (
    <div className="battle-panel">
      <header className="battle-header">
        <div>
          <h1>猜招戰鬥系統 — 開發測試控制台</h1>
          <div className="muted">
            核心戰鬥引擎與 UI 完全分離；此介面僅用於驗證謀略規劃、資源預留、逐步交鋒與事件紀錄
          </div>
        </div>
        <div className="battle-header-meta">
          <span className="badge badge-accent">第 {battleState.roundNumber} 回合</span>
          <span className="badge">階段：{battleState.phase}</span>
          {battleState.outcome.status === 'winner' && (
            <span className="badge badge-success">勝者：{names[battleState.outcome.winner]}</span>
          )}
          {battleState.outcome.status === 'undecided' && (
            <span className="badge badge-warn">尚未定案（雙方同時 HP 歸零）</span>
          )}
          <button type="button" className="btn" onClick={handleResetAllDefaults}>
            回復全部預設值
          </button>
          <button type="button" className="btn btn-danger" onClick={handleReset}>
            重新開始測試
          </button>
        </div>
      </header>

      <div className="two-col-grid">
        <CharacterStatsEditor
          side="playerA"
          label="Player A"
          character={battleState.fighters.playerA.character}
          disabled={!canEditBaseStats}
          onChange={handleCharacterChange}
        />
        <CharacterStatsEditor
          side="playerB"
          label="Player B"
          character={battleState.fighters.playerB.character}
          disabled={!canEditBaseStats}
          onChange={handleCharacterChange}
        />
      </div>

      <BattleConfigEditor
        config={battleState.config}
        disabled={battleState.phase !== 'strategy'}
        onChange={handleConfigChange}
      />

      <div className="two-col-grid">
        <FighterStatusSummary
          fighter={battleState.fighters.playerA}
          currentSlotIndex={battleState.currentSlotIndex}
          phase={battleState.phase}
        />
        <FighterStatusSummary
          fighter={battleState.fighters.playerB}
          currentSlotIndex={battleState.currentSlotIndex}
          phase={battleState.phase}
        />
      </div>

      {battleState.phase === 'strategy' && (
        <>
          <div className="two-col-grid">
            <StrategyPlannerCard
              label={names.playerA}
              fighter={battleState.fighters.playerA}
              commands={commandsA}
              skillPlacements={skillsA}
              livePlan={previewPlanA}
              config={battleState.config}
              disabled={false}
              onCommandsChange={setCommandsA}
              onSkillsChange={setSkillsA}
            />
            <StrategyPlannerCard
              label={names.playerB}
              fighter={battleState.fighters.playerB}
              commands={commandsB}
              skillPlacements={skillsB}
              livePlan={previewPlanB}
              config={battleState.config}
              disabled={false}
              onCommandsChange={setCommandsB}
              onSkillsChange={setSkillsB}
            />
          </div>

          <div className="panel-card">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong>謀略階段就緒：</strong>
                <span className="muted">
                  雙方皆須排滿 {battleState.config.requiredCommandSlots} 格指令且不可超出可用 MP /
                  EP 預留額度
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!isPlanValidForSubmission}
                onClick={handleStartClash}
              >
                鎖定預留資源並開始交鋒（第 {battleState.roundNumber} 回合）
              </button>
            </div>
            {!isPlanValidForSubmission && (
              <div className="error-list" style={{ marginTop: 8 }}>
                目前雙方謀略規劃尚未通過檢查（請確認雙方均已排滿{' '}
                {battleState.config.requiredCommandSlots}{' '}
                格指令，且預留資源未超過可用資源），無法提交進入交鋒階段。
              </div>
            )}
            {submitError && (
              <div className="error-list" style={{ marginTop: 8 }}>
                {submitError}
              </div>
            )}
          </div>
        </>
      )}

      {battleState.phase === 'clash' && (
        <div className="panel-card">
          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>交鋒階段控制：</strong>
              <span className="mono">
                下一結算槽位 #{battleState.currentSlotIndex + 1} / {battleState.totalSlots}
              </span>
            </div>
            <div className="row-actions">
              <button type="button" className="btn btn-primary" onClick={handleStepClash}>
                逐步結算下一個指令
              </button>
              <button type="button" className="btn" onClick={handleRunRoundEnd}>
                一次結算本回合剩餘指令
              </button>
            </div>
          </div>
        </div>
      )}

      {battleState.phase === 'finished' && (
        <div className="panel-card">
          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>戰鬥結束：</strong>
              {battleState.outcome.status === 'winner' ? (
                <span>
                  獲勝方為 <strong>{names[battleState.outcome.winner]}</strong>
                  （後續指令已停止，未執行資源已釋放）
                </span>
              ) : (
                <span>
                  結果狀態為 <strong>Undecided（尚未定案）</strong>
                  ：雙方在同一次指令結算後同時 HP 歸零，已停止後續指令並保留未定狀態。
                </span>
              )}
            </div>
            <button type="button" className="btn btn-primary" onClick={handleReset}>
              重新開始測試
            </button>
          </div>
        </div>
      )}

      <BattleEventLog events={battleState.events} names={names} />
    </div>
  );
}
