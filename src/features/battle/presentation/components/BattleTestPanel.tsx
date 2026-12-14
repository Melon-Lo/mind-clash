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
import { buildBattlePlan } from '../../application/battle-planner.ts';
import {
  buildEnemyIntelView,
  type EnemyRoundPlan,
  generateEnemyStrategyPlan,
} from '../../application/enemy-intel.ts';
import { DEFAULT_BATTLE_CONFIG, DEFAULT_TEST_CHARACTERS } from '../../config/battle-config.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattleState, FighterBattleState } from '../../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../../domain/types/character.ts';
import {
  derivePlanInputs,
  getPlannedResourceUsage,
  type SequenceItem,
} from '../utils/sequence-items.ts';
import {
  BADGE_ACCENT_CLASS,
  BADGE_DANGER_CLASS,
  BADGE_NEUTRAL_CLASS,
  BADGE_SUCCESS_CLASS,
  BADGE_WARN_CLASS,
  BTN_CLASS,
  BTN_DANGER_CLASS,
  BTN_PRIMARY_CLASS,
  COMMAND_COLOR_CLASSES,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  TWO_COL_GRID_CLASS,
} from '../utils/ui-styles.ts';
import { BattleConfigEditor } from './BattleConfigEditor.tsx';
import { BattleEventLog } from './BattleEventLog.tsx';
import { CharacterStatsEditor } from './CharacterStatsEditor.tsx';
import { EnemyInsightCard } from './EnemyInsightCard.tsx';
import { MobileBattleView } from './MobileBattleView.tsx';
import { ResourceBar } from './ResourceBar.tsx';
import { StrategyPlannerCard } from './StrategyPlannerCard.tsx';

function FighterStatusSummary({
  fighter,
  currentSlotIndex,
  phase,
  previewReservedMp,
  previewReservedEp,
}: {
  readonly fighter: FighterBattleState;
  readonly currentSlotIndex: number;
  readonly phase: BattleState['phase'];
  readonly previewReservedMp: number;
  readonly previewReservedEp: number;
}) {
  const hpMax = Math.max(1, fighter.character.stats.hp);
  const hpRatio = fighter.hp / hpMax;
  const hpBarColor =
    hpRatio <= 0.25 ? 'bg-red-500' : hpRatio <= 0.5 ? 'bg-amber-500' : 'bg-emerald-500';
  const rpBarColor = fighter.rp === 0 ? 'bg-red-500' : 'bg-amber-500';

  const displayedMpReserved = phase === 'strategy' ? previewReservedMp : fighter.mp.reserved;
  const displayedEpReserved = phase === 'strategy' ? previewReservedEp : fighter.ep.reserved;

  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={PANEL_TITLE_CLASS}>{fighter.character.name} 目前狀態</h3>
        {fighter.rp === 0 && <span className={BADGE_DANGER_CLASS}>RP 歸零（後續受傷 ×1.5）</span>}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2.5 max-[640px]:grid-cols-1">
        <ResourceBar
          label="HP"
          current={fighter.hp}
          max={fighter.character.stats.hp}
          barColorClass={hpBarColor}
        />
        <ResourceBar
          label="RP"
          current={fighter.rp}
          max={fighter.character.stats.rp}
          barColorClass={rpBarColor}
        />
        <ResourceBar
          label="MP"
          current={fighter.mp.current}
          max={fighter.character.stats.mp}
          reserved={displayedMpReserved}
          barColorClass="bg-sky-500"
        />
        <ResourceBar
          label="EP"
          current={fighter.ep.current}
          max={fighter.character.stats.ep}
          reserved={displayedEpReserved}
          barColorClass="bg-violet-500"
        />
      </div>

      {fighter.plan && (
        <div className="mt-3">
          <div className={`mb-1.5 ${MUTED_TEXT_CLASS}`}>已鎖定指令序列：</div>
          <div className="mb-3 flex min-h-11 flex-nowrap gap-2 overflow-x-auto rounded-lg border border-dashed border-border bg-code-bg p-2.5">
            {fighter.plan.commands.map((cmd) => (
              <span
                key={cmd.slotIndex}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs font-semibold ${
                  COMMAND_COLOR_CLASSES[cmd.commandType]
                } ${cmd.isUsedBySkill ? 'ring-2 ring-accent' : ''} ${
                  phase === 'clash' && cmd.slotIndex === currentSlotIndex
                    ? 'outline-2 outline-accent'
                    : ''
                }`}
              >
                #{cmd.slotIndex + 1} {cmd.commandType}
              </span>
            ))}
          </div>

          {fighter.plan.skillReservations.length > 0 && (
            <div className="mb-3 flex flex-col gap-1.5">
              {fighter.plan.skillReservations.map((res) => (
                <div
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-code-bg px-2.5 py-2 text-xs"
                  key={res.id}
                >
                  <span>
                    招式 <strong>{res.skillId}</strong> (#{res.startSlot + 1}–#
                    {res.endSlot + 1})
                  </span>
                  <span className={BADGE_NEUTRAL_CLASS}>{res.status}</span>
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
  const [viewMode, setViewMode] = useState<'mobile' | 'dev'>('mobile');
  const [battleState, setBattleState] = useState<BattleState>(() =>
    initializeBattle(DEFAULT_TEST_CHARACTERS, DEFAULT_BATTLE_CONFIG),
  );
  const [itemsA, setItemsA] = useState<readonly SequenceItem[]>([]);
  const [enemyRoundPlan, setEnemyRoundPlan] = useState<EnemyRoundPlan>(() =>
    generateEnemyStrategyPlan(
      initializeBattle(DEFAULT_TEST_CHARACTERS, DEFAULT_BATTLE_CONFIG).fighters.playerB,
      DEFAULT_BATTLE_CONFIG,
    ),
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingRoundEndState, setPendingRoundEndState] = useState<BattleState | null>(null);

  const { commands: commandsA, skillPlacements: skillsA } = derivePlanInputs(
    itemsA,
    battleState.config.requiredCommandSlots,
  );
  const usageA = getPlannedResourceUsage(itemsA, battleState.config);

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
    commands: enemyRoundPlan.planInput.commands,
    skillPlacements: enemyRoundPlan.planInput.skillPlacements,
    availableMp: battleState.fighters.playerB.mp.available,
    availableEp: battleState.fighters.playerB.ep.available,
    config: battleState.config,
    reservationIdPrefix: 'preview-b',
  });
  const isPlanValidForSubmission =
    battleState.phase === 'strategy' && previewPlanA.isValid && previewPlanB.isValid;

  const playerInsight = battleState.fighters.playerA.character.stats.insight ?? 0;
  const enemyIntel = buildEnemyIntelView(enemyRoundPlan, playerInsight, battleState.config);

  const handleCharacterChange = (side: PlayerSide, nextChar: Character) => {
    setBattleState((prev) => {
      const nextState = updateCharacterInStrategy(prev, side, nextChar);
      if (side === 'playerB') {
        setEnemyRoundPlan(generateEnemyStrategyPlan(nextState.fighters.playerB, nextState.config));
      }
      return nextState;
    });
  };

  const handleConfigChange = (nextConfig: BattleConfig) => {
    setBattleState((prev) => {
      const nextState = updateBattleConfigInStrategy(prev, nextConfig);
      setEnemyRoundPlan(generateEnemyStrategyPlan(nextState.fighters.playerB, nextState.config));
      return nextState;
    });
    setSubmitError(null);
  };

  const handleStartClash = () => {
    const result = submitBattlePlans(battleState, {
      playerA: { commands: commandsA, skillPlacements: skillsA },
      playerB: enemyRoundPlan.planInput,
    });

    if (!result.ok) {
      const msgA = result.errors.playerA.map((e) => e.message).join('、');
      const msgB = result.errors.playerB.map((e) => e.message).join('、');
      setSubmitError(
        [
          msgA ? `${battleState.fighters.playerA.character.name}: ${msgA}` : '',
          msgB ? `${battleState.fighters.playerB.character.name}: ${msgB}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
      );
      return;
    }

    setSubmitError(null);
    setBattleState(result.state);
  };

  const commitRoundEndState = (nextState: BattleState) => {
    setPendingRoundEndState(null);
    setBattleState(nextState);
    if (nextState.phase === 'strategy') {
      setItemsA([]);
      setEnemyRoundPlan(generateEnemyStrategyPlan(nextState.fighters.playerB, nextState.config));
    }
  };

  const handleStepClash = () => {
    if (pendingRoundEndState !== null) {
      commitRoundEndState(pendingRoundEndState);
      return;
    }

    const res = stepClash(battleState);
    if (res.state.phase !== 'clash') {
      setPendingRoundEndState(res.state);
      setBattleState({
        ...res.state,
        phase: 'clash',
        roundNumber: battleState.roundNumber,
        currentSlotIndex: battleState.totalSlots,
        fighters: {
          playerA: {
            ...res.state.fighters.playerA,
            plan: battleState.fighters.playerA.plan,
          },
          playerB: {
            ...res.state.fighters.playerB,
            plan: battleState.fighters.playerB.plan,
          },
        },
      });
      return;
    }

    setBattleState(res.state);
  };

  const handleRunRoundEnd = () => {
    if (pendingRoundEndState !== null) {
      commitRoundEndState(pendingRoundEndState);
      return;
    }
    const res = runClashToRoundEnd(battleState);
    commitRoundEndState(res.state);
  };

  const handleReset = () => {
    const currentCharacters: Readonly<Record<PlayerSide, Character>> = {
      playerA: battleState.fighters.playerA.character,
      playerB: battleState.fighters.playerB.character,
    };
    const nextState = resetBattle(currentCharacters, battleState.config);
    setPendingRoundEndState(null);
    setBattleState(nextState);
    setItemsA([]);
    setEnemyRoundPlan(generateEnemyStrategyPlan(nextState.fighters.playerB, nextState.config));
    setSubmitError(null);
  };

  const handleResetAllDefaults = () => {
    const nextState = resetBattle(DEFAULT_TEST_CHARACTERS, DEFAULT_BATTLE_CONFIG);
    setPendingRoundEndState(null);
    setBattleState(nextState);
    setItemsA([]);
    setEnemyRoundPlan(generateEnemyStrategyPlan(nextState.fighters.playerB, nextState.config));
    setSubmitError(null);
  };

  const names: Readonly<Record<PlayerSide, string>> = {
    playerA: battleState.fighters.playerA.character.name,
    playerB: battleState.fighters.playerB.character.name,
  };

  if (viewMode === 'mobile') {
    return (
      <MobileBattleView
        battleState={battleState}
        itemsA={itemsA}
        previewPlanA={previewPlanA}
        enemyIntel={enemyIntel}
        submitError={submitError}
        onItemsAChange={setItemsA}
        onStartClash={handleStartClash}
        onStepClash={handleStepClash}
        onRunRoundEnd={handleRunRoundEnd}
        onReset={handleReset}
        onCharacterChange={handleCharacterChange}
        onConfigChange={handleConfigChange}
        onSwitchToDevView={() => setViewMode('dev')}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1360px] p-5 text-left text-sm leading-normal text-fg-heading">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="m-0 font-heading text-2xl font-medium tracking-[-0.02em] text-fg-heading">
            猜招戰鬥系統 — 開發測試控制台
          </h1>
          <div className={MUTED_TEXT_CLASS}>
            核心戰鬥引擎與 UI 完全分離；此介面僅用於驗證謀略規劃、資源預留、逐步交鋒與事件紀錄
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={BADGE_ACCENT_CLASS}>第 {battleState.roundNumber} 回合</span>
          <span className={BADGE_NEUTRAL_CLASS}>階段：{battleState.phase}</span>
          {battleState.outcome.status === 'winner' && (
            <span className={BADGE_SUCCESS_CLASS}>勝者：{names[battleState.outcome.winner]}</span>
          )}
          {battleState.outcome.status === 'undecided' && (
            <span className={BADGE_WARN_CLASS}>勝負未定（雙方同時 HP 歸零）</span>
          )}
          <button type="button" className={BTN_PRIMARY_CLASS} onClick={() => setViewMode('mobile')}>
            手機遊戲視圖
          </button>
          <button type="button" className={BTN_CLASS} onClick={handleResetAllDefaults}>
            回復全部預設值
          </button>
          <button
            type="button"
            className={`${BTN_CLASS} ${BTN_DANGER_CLASS}`}
            onClick={handleReset}
          >
            重新開始測試
          </button>
        </div>
      </header>

      <div className={TWO_COL_GRID_CLASS}>
        <CharacterStatsEditor
          side="playerA"
          label="我方"
          character={battleState.fighters.playerA.character}
          disabled={!canEditBaseStats}
          onChange={handleCharacterChange}
        />
        <CharacterStatsEditor
          side="playerB"
          label="敵方"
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

      <div className={TWO_COL_GRID_CLASS}>
        <FighterStatusSummary
          fighter={battleState.fighters.playerA}
          currentSlotIndex={battleState.currentSlotIndex}
          phase={battleState.phase}
          previewReservedMp={usageA.reservedMp}
          previewReservedEp={usageA.reservedEp}
        />
        <FighterStatusSummary
          fighter={battleState.fighters.playerB}
          currentSlotIndex={battleState.currentSlotIndex}
          phase={battleState.phase}
          previewReservedMp={0}
          previewReservedEp={0}
        />
      </div>

      {battleState.phase === 'strategy' && (
        <>
          <div className={TWO_COL_GRID_CLASS}>
            <StrategyPlannerCard
              label={names.playerA}
              fighter={battleState.fighters.playerA}
              items={itemsA}
              livePlan={previewPlanA}
              config={battleState.config}
              disabled={false}
              onItemsChange={setItemsA}
            />
            <EnemyInsightCard
              enemyName={names.playerB}
              insight={playerInsight}
              intel={enemyIntel}
              config={battleState.config}
            />
          </div>

          <div className={PANEL_CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>謀略階段就緒：</strong>
                <span className={MUTED_TEXT_CLASS}>
                  我方須排滿 {battleState.config.requiredCommandSlots} 格指令且不可超出可用 MP / EP
                  預留額度（敵方已預先排定指令）
                </span>
              </div>
              <button
                type="button"
                className={BTN_PRIMARY_CLASS}
                disabled={!isPlanValidForSubmission}
                onClick={handleStartClash}
              >
                交鋒！（第 {battleState.roundNumber} 回合）
              </button>
            </div>
            {!isPlanValidForSubmission && (
              <div className="mt-2 text-xs text-red-600 dark:text-red-400">
                目前我方謀略規劃尚未通過檢查（請確認已排滿 {battleState.config.requiredCommandSlots}{' '}
                格指令，且預留資源未超過可用資源），無法進入交鋒階段。
              </div>
            )}
            {submitError && (
              <div className="mt-2 text-xs text-red-600 dark:text-red-400">{submitError}</div>
            )}
          </div>
        </>
      )}

      {battleState.phase === 'clash' && (
        <div className={PANEL_CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>交鋒階段控制：</strong>
              <span className="font-mono">
                下一結算槽位 #{battleState.currentSlotIndex + 1} / {battleState.totalSlots}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={BTN_PRIMARY_CLASS} onClick={handleStepClash}>
                逐步結算下一個指令
              </button>
              <button type="button" className={BTN_CLASS} onClick={handleRunRoundEnd}>
                一次結算本回合剩餘指令
              </button>
            </div>
          </div>
        </div>
      )}

      {battleState.phase === 'finished' && (
        <div className={PANEL_CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>戰鬥結束：</strong>
              {battleState.outcome.status === 'winner' ? (
                <span>
                  獲勝方為 <strong>{names[battleState.outcome.winner]}</strong>
                  （後續指令已停止，未執行資源已釋放）
                </span>
              ) : (
                <span>
                  結果狀態為 <strong>勝負未定（平手）</strong>
                  ：雙方在同一次指令結算後同時 HP 歸零，已停止後續指令。
                </span>
              )}
            </div>
            <button type="button" className={BTN_PRIMARY_CLASS} onClick={handleReset}>
              重新開始測試
            </button>
          </div>
        </div>
      )}

      <BattleEventLog events={battleState.events} names={names} />
    </div>
  );
}
