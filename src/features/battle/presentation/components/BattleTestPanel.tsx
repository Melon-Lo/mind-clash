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
import type { BattleState } from '../../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../../domain/types/character.ts';
import { derivePlanInputs, type SequenceItem } from '../utils/sequence-items.ts';
import { MobileBattleView } from './MobileBattleView.tsx';

export function BattleTestPanel() {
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

  const previewPlanA = buildBattlePlan({
    commands: commandsA,
    skillPlacements: skillsA,
    availableMp: battleState.fighters.playerA.mp.available,
    availableEp: battleState.fighters.playerA.ep.available,
    config: battleState.config,
    reservationIdPrefix: 'preview-a',
  });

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
    />
  );
}
