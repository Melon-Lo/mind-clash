import { Eye, Pause, Play, StepForward, Swords } from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { preloadSpriteImages } from '@/components/sprite-cache.ts';
import { SpriteEffect } from '@/components/SpriteEffect.tsx';
import { Toast } from '@/components/Toast.tsx';
import { useToast } from '@/components/use-toast.ts';

import { getRemainingCommandPool } from '../../application/battle-planner.ts';
import type { EnemyIntelView } from '../../application/enemy-intel.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattleEvent, SkillEvaluationRecord } from '../../domain/types/battle-event.ts';
import type { BattlePlan } from '../../domain/types/battle-plan.ts';
import type { BattleState } from '../../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../../domain/types/character.ts';
import { COMMAND_TYPES, type CommandType } from '../../domain/types/command.ts';
import type { Skill } from '../../domain/types/skill.ts';
import {
  buildCommandClashNarrationLines,
  sumTriggeredSkillBonusDamage,
} from '../utils/clash-narration.tsx';
import {
  getCommandShortText,
  getCommandSingleCharText,
  getCommandText,
} from '../utils/command-labels.ts';
import {
  canFitSequenceInPool,
  canPlaceAtSlot,
  countPossibleSkillFormations,
  createSequenceUid,
  findFirstAvailableSlot,
  getItemSlotCount,
  getPlacedCommandsList,
  getPlannedResourceUsage,
  getSequenceEpCost,
  type SequenceItem,
} from '../utils/sequence-items.ts';
import {
  type ActiveStageVfx,
  resolveActiveStageVfx,
  SAME_ELEMENT_CLASH_VFX,
  SKILL_VFX_BY_ID,
} from '../utils/skill-vfx.ts';
import { resolveStageBackground } from '../utils/stage-backgrounds.ts';
import { COMMAND_COLOR_CLASSES, SKILL_COLOR_CLASS } from '../utils/ui-styles.ts';
import { BattleConfigEditor } from './BattleConfigEditor.tsx';
import { BattleEventLog } from './BattleEventLog.tsx';
import { CharacterStatsEditor } from './CharacterStatsEditor.tsx';
import { CommandBadge, CommandLabel, CommandLucideIcon } from './CommandBadge.tsx';
import { type SoldierAction, SoldierSprite } from './SoldierSprite.tsx';

interface MobileBattleViewProps {
  readonly battleState: BattleState;
  readonly itemsA: readonly SequenceItem[];
  readonly previewPlanA: BattlePlan;
  readonly enemyIntel: EnemyIntelView;
  readonly submitError: string | null;
  readonly onItemsAChange: (nextItems: readonly SequenceItem[]) => void;
  readonly onStartClash: () => void;
  readonly onStepClash: () => void;
  readonly onReset: () => void;
  readonly onCharacterChange: (side: PlayerSide, nextChar: Character) => void;
  readonly onConfigChange: (nextConfig: BattleConfig) => void;
}

type DragOrigin =
  | {
      readonly kind: 'sequence';
      readonly uid: string;
      readonly length: number;
      readonly isSkill: boolean;
      readonly label: string;
    }
  | {
      readonly kind: 'palette-command';
      readonly commandType: CommandType;
      readonly length: 1;
      readonly isSkill: false;
      readonly label: string;
    }
  | {
      readonly kind: 'palette-skill';
      readonly skill: Skill;
      readonly length: number;
      readonly isSkill: true;
      readonly label: string;
    };

interface PointerDragState {
  readonly origin: DragOrigin;
  readonly startX: number;
  readonly startY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly hasMoved: boolean;
  readonly targetSlot: number | null;
  readonly isRemoveZone: boolean;
  readonly dropMode: 'place' | 'swap' | 'invalid';
}

const FF6_WINDOW_CLASS =
  'rounded-lg border-2 border-slate-300/80 bg-gradient-to-b from-[#172554]/95 to-[#0b132b]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]';

const COMMAND_CLASH_CARD_CLASSES: Readonly<Record<CommandType, string>> = {
  AW: 'border-blue-400 bg-blue-950/90 text-blue-200',
  AF: 'border-red-400 bg-red-950/90 text-red-200',
  AE: 'border-emerald-400 bg-emerald-950/90 text-emerald-200',
  D: 'border-amber-400 bg-amber-950/90 text-amber-200',
  B: 'border-purple-400 bg-purple-950/90 text-purple-200',
};

function getHpBarColor(current: number, max: number): string {
  const ratio = max > 0 ? current / max : 0;
  if (ratio < 0.25) {
    return 'bg-red-500';
  }
  if (ratio < 0.5) {
    return 'bg-orange-500';
  }
  return 'bg-emerald-500';
}

function PixelMiniBar({
  label,
  current,
  max,
  reserved = 0,
  barColor,
  hideLabel = false,
  hideText = false,
  barHeightClass = 'h-4.5',
}: {
  readonly label: string;
  readonly current: number;
  readonly max: number;
  readonly reserved?: number;
  readonly barColor: string;
  readonly hideLabel?: boolean;
  readonly hideText?: boolean;
  readonly barHeightClass?: string;
}) {
  const safeMax = Math.max(1, max, current);
  const clampedReserved = Math.max(0, reserved);
  const isOverflow = clampedReserved > current;
  const available = Math.max(0, current - clampedReserved);
  const availablePct = Math.min(100, (available / safeMax) * 100);
  const reservedPct = Math.min(
    100 - availablePct,
    (Math.min(current, clampedReserved) / safeMax) * 100,
  );

  return (
    <div className="flex items-center gap-1.5 text-sm leading-none">
      {!hideLabel && <span className="w-6 shrink-0 font-mono text-xs text-slate-200">{label}</span>}
      <div
        className={`relative flex ${barHeightClass} flex-1 overflow-hidden rounded-xs border bg-slate-950 ${
          isOverflow ? 'border-red-500' : 'border-slate-500/80'
        }`}
        aria-label={`${label} ${current}/${safeMax}`}
      >
        {availablePct > 0 && (
          <div
            className={`h-full transition-all duration-150 ${barColor}`}
            style={{ width: `${availablePct}%` }}
          />
        )}
        {reservedPct > 0 && (
          <div
            className={`h-full border border-dashed ${
              isOverflow ? 'border-red-400 bg-red-500/50' : 'border-amber-300 bg-amber-400/50'
            }`}
            style={{ width: `${reservedPct}%` }}
          />
        )}
        {!hideText && (
          <span
            className={`pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-xs [text-shadow:0_1px_2px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.95)] ${
              isOverflow ? 'text-red-300' : 'text-white'
            }`}
          >
            {clampedReserved > 0
              ? `${available}(-${label}${clampedReserved})`
              : `${current}/${safeMax}`}
          </span>
        )}
      </div>
    </div>
  );
}

function FighterHpRpBar({
  hp,
  maxHp,
  rp,
  maxRp,
  compact = false,
}: {
  readonly hp: number;
  readonly maxHp: number;
  readonly rp: number;
  readonly maxRp: number;
  readonly compact?: boolean;
}) {
  const rpPct = maxRp > 0 ? Math.min(100, Math.max(0, (rp / maxRp) * 100)) : 0;

  return (
    <div className="flex w-full flex-col drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]">
      <PixelMiniBar
        label="HP"
        current={hp}
        max={maxHp}
        barColor={getHpBarColor(hp, maxHp)}
        hideLabel
        hideText={compact}
        barHeightClass={compact ? 'h-2' : 'h-4.5'}
      />
      <div
        className={`${compact ? 'h-[3px]' : 'h-[5px]'} w-full overflow-hidden rounded-b-xs border border-t-0 border-slate-500/80 bg-slate-950`}
        aria-label={`RP ${rp}/${maxRp}`}
      >
        <div
          className={`h-full transition-all duration-150 ${rp === 0 ? 'bg-red-500' : 'bg-amber-400'}`}
          style={{ width: `${rpPct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * 計算將序列中的 item 移動到 targetSlot 時，是否可直接放置或與重疊的單一項目互換。
 */
function resolveSequenceDrop(
  items: readonly SequenceItem[],
  movingItem: SequenceItem,
  targetSlot: number,
  totalSlots: number,
): { readonly mode: 'place' | 'swap' | 'invalid'; readonly nextItems?: readonly SequenceItem[] } {
  const movingLen = getItemSlotCount(movingItem);
  if (targetSlot < 0 || targetSlot + movingLen > totalSlots) {
    return { mode: 'invalid' };
  }

  if (canPlaceAtSlot(items, targetSlot, movingLen, totalSlots, movingItem.uid)) {
    return {
      mode: 'place',
      nextItems: items.map((item) =>
        item.uid === movingItem.uid ? { ...item, startSlot: targetSlot } : item,
      ),
    };
  }

  const targetEnd = targetSlot + movingLen - 1;
  const overlapping = items.filter((item) => {
    if (item.uid === movingItem.uid) {
      return false;
    }
    const start = item.startSlot;
    const end = start + getItemSlotCount(item) - 1;
    return targetSlot <= end && targetEnd >= start;
  });

  if (overlapping.length !== 1) {
    return { mode: 'invalid' };
  }

  const other = overlapping[0];
  const otherLen = getItemSlotCount(other);
  const oldStart = movingItem.startSlot;

  const tempWithoutBoth = items.filter(
    (item) => item.uid !== movingItem.uid && item.uid !== other.uid,
  );
  const movingFitsTarget = canPlaceAtSlot(tempWithoutBoth, targetSlot, movingLen, totalSlots);
  const otherFitsOld = canPlaceAtSlot(tempWithoutBoth, oldStart, otherLen, totalSlots);
  const swappedOverlap =
    targetSlot <= oldStart + otherLen - 1 && targetSlot + movingLen - 1 >= oldStart;

  if (movingFitsTarget && otherFitsOld && !swappedOverlap) {
    return {
      mode: 'swap',
      nextItems: items.map((item) => {
        if (item.uid === movingItem.uid) {
          return { ...item, startSlot: targetSlot };
        }
        if (item.uid === other.uid) {
          return { ...item, startSlot: oldStart };
        }
        return item;
      }),
    };
  }

  return { mode: 'invalid' };
}

function collectSkillRestorePopups(evaluations: readonly SkillEvaluationRecord[]): {
  readonly hpHeal: number;
  readonly extraLabels: readonly string[];
} {
  let hpHeal = 0;
  const extraLabels: string[] = [];
  for (const evaluation of evaluations) {
    if (!evaluation.triggered) continue;
    for (const effect of evaluation.appliedEffects) {
      if (effect.type === 'restore_hp' && effect.amount > 0) {
        hpHeal += effect.amount;
      } else if (effect.type === 'restore_rp' && effect.amount > 0) {
        extraLabels.push(`+${effect.amount} RP`);
      } else if (effect.type === 'restore_ep' && effect.amount > 0) {
        extraLabels.push(`+${effect.amount} EP`);
      } else if (effect.type === 'restore_mp' && effect.amount > 0) {
        extraLabels.push(`+${effect.amount} MP`);
      } else if (effect.type === 'grant_mind_eye') {
        extraLabels.push('✦ 心眼');
      }
    }
  }
  return { hpHeal, extraLabels };
}

export function MobileBattleView({
  battleState,
  itemsA,
  previewPlanA,
  enemyIntel,
  submitError,
  onItemsAChange,
  onStartClash,
  onStepClash,
  onReset,
  onCharacterChange,
  onConfigChange,
}: MobileBattleViewProps) {
  const [modalMode, setModalMode] = useState<'none' | 'log' | 'config'>('none');
  const [showEnemyIntel, setShowEnemyIntel] = useState(false);
  const [showMindEyeTip, setShowMindEyeTip] = useState(false);
  const [paletteTab, setPaletteTab] = useState<'all' | 'commands' | 'skills'>('all');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [clashSubStep, setClashSubStep] = useState<'command' | 'skill'>('command');
  const [animBeat, setAnimBeat] = useState<'reveal' | 'impact'>('impact');
  const [hitReadyKey, setHitReadyKey] = useState<string | null>(null);
  const [dragState, setDragState] = useState<PointerDragState | null>(null);
  const { toast, showToast, clearToast } = useToast();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const eyeBtnRef = useRef<HTMLButtonElement | null>(null);
  const intelPopoverRef = useRef<HTMLDivElement | null>(null);
  const handleNextStepRef = useRef<() => void>(() => {});
  const suppressNextClickRef = useRef(false);
  const paletteScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (paletteScrollRef.current) {
      paletteScrollRef.current.scrollTop = 0;
    }
  }, [paletteTab]);

  useEffect(() => {
    preloadSpriteImages([
      ...Object.values(SKILL_VFX_BY_ID)
        .flat()
        .map((vfx) => vfx.src),
      SAME_ELEMENT_CLASH_VFX.src,
    ]);
  }, []);

  const currentRoundEventsForEffect = battleState.events.filter(
    (ev) => ev.roundNumber === battleState.roundNumber,
  );
  const hasCurrentRoundEvent = currentRoundEventsForEffect.length > 0;

  // 揭曉／施放後延遲一拍才進入傷害結算動畫（製造時間差）
  useEffect(() => {
    if (battleState.phase !== 'clash' || !hasCurrentRoundEvent || animBeat !== 'reveal') {
      return undefined;
    }
    const beatDelay = playbackSpeed === 2 ? 240 : 450;
    const timer = window.setTimeout(() => {
      setAnimBeat('impact');
    }, beatDelay);
    return () => window.clearTimeout(timer);
  }, [battleState.phase, hasCurrentRoundEvent, animBeat, playbackSpeed]);

  // 進入結算拍時，待攻擊動畫揮擊接近結束再觸發受擊閃白與傷害數字
  const currentImpactSlot = hasCurrentRoundEvent
    ? currentRoundEventsForEffect[currentRoundEventsForEffect.length - 1]?.slotIndex
    : null;
  const currentImpactKey =
    battleState.phase === 'clash' && currentImpactSlot !== null && animBeat === 'impact'
      ? `${battleState.roundNumber}-${currentImpactSlot}-${clashSubStep}-${animBeat}`
      : null;

  useEffect(() => {
    if (!currentImpactKey) {
      return undefined;
    }
    const hitDelay = playbackSpeed === 2 ? 200 : 380;
    const timer = window.setTimeout(() => {
      setHitReadyKey(currentImpactKey);
    }, hitDelay);
    return () => window.clearTimeout(timer);
  }, [currentImpactKey, playbackSpeed]);

  // 交鋒階段若手動開啟自動播放，待該拍傷害演出完成後自動進下一步
  useEffect(() => {
    if (battleState.phase !== 'clash' || !isAutoPlaying) {
      return undefined;
    }
    if (hasCurrentRoundEvent && animBeat === 'reveal') {
      return undefined;
    }
    const baseDelay = battleState.currentSlotIndex === 0 ? 450 : 950;
    const delay = playbackSpeed === 2 ? Math.round(baseDelay * 0.55) : baseDelay;
    const timer = window.setTimeout(() => {
      handleNextStepRef.current();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    battleState.phase,
    battleState.currentSlotIndex,
    clashSubStep,
    animBeat,
    hasCurrentRoundEvent,
    isAutoPlaying,
    playbackSpeed,
  ]);

  // 敵方情資氣泡：依眼睛按鈕位置即時計算，優先往上展開；上方空間不足則往下，並始終限制在螢幕可視範圍內
  useLayoutEffect(() => {
    if (!showEnemyIntel) {
      return undefined;
    }
    const VIEWPORT_MARGIN = 8;
    const ANCHOR_GAP = 6;
    const PREFERRED_WIDTH = 270;

    const placePopover = () => {
      const btn = eyeBtnRef.current;
      const pop = intelPopoverRef.current;
      if (!btn || !pop) {
        return;
      }
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const containerRect = containerRef.current?.getBoundingClientRect();
      const boundsLeft = (containerRect?.left ?? 0) + VIEWPORT_MARGIN;
      const boundsRight = (containerRect?.right ?? viewportW) - VIEWPORT_MARGIN;
      const boundsTop = (containerRect?.top ?? 0) + VIEWPORT_MARGIN;
      const boundsBottom = (containerRect?.bottom ?? viewportH) - VIEWPORT_MARGIN;
      const anchor = btn.getBoundingClientRect();

      // 先決定寬度並重設高度限制，再量測實際內容高度
      const width = Math.min(PREFERRED_WIDTH, Math.max(120, boundsRight - boundsLeft));
      pop.style.width = `${width}px`;
      pop.style.maxHeight = 'none';
      const contentHeight = pop.scrollHeight;

      const spaceAbove = anchor.top - ANCHOR_GAP - boundsTop;
      const spaceBelow = boundsBottom - anchor.bottom - ANCHOR_GAP;

      let top: number;
      let maxHeight: number | null = null;
      if (contentHeight <= spaceAbove) {
        top = anchor.top - ANCHOR_GAP - contentHeight;
      } else if (contentHeight <= spaceBelow) {
        top = anchor.bottom + ANCHOR_GAP;
      } else if (spaceAbove >= spaceBelow) {
        // 上下都放不下：選空間較大的一側並限制高度、內容可捲動
        maxHeight = Math.max(80, spaceAbove);
        top = anchor.top - ANCHOR_GAP - maxHeight;
      } else {
        maxHeight = Math.max(80, spaceBelow);
        top = anchor.bottom + ANCHOR_GAP;
      }
      top = Math.max(boundsTop, top);

      // 水平方向以按鈕左緣對齊，並夾在主容器左右邊界之內
      const preferredLeft = anchor.left;
      const left = Math.min(Math.max(boundsLeft, preferredLeft), boundsRight - width);

      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
      pop.style.maxHeight = maxHeight === null ? 'none' : `${maxHeight}px`;
      pop.style.visibility = 'visible';
    };

    placePopover();
    window.addEventListener('resize', placePopover);
    window.addEventListener('scroll', placePopover, true);
    return () => {
      window.removeEventListener('resize', placePopover);
      window.removeEventListener('scroll', placePopover, true);
    };
  }, [showEnemyIntel, enemyIntel]);

  const { config, fighters, phase, roundNumber, events, outcome } = battleState;
  const player = fighters.playerA;
  const enemy = fighters.playerB;
  const requiredSlots = config.requiredCommandSlots;

  const placedCommands = getPlacedCommandsList(itemsA);
  const remainingPool = getRemainingCommandPool(placedCommands, config);
  const { reservedMp, reservedEp } = getPlannedResourceUsage(itemsA, config);
  const availableMp = player.mp.current - reservedMp;
  const availableEp = player.ep.current - reservedEp;

  const findSkill = (skillId: string): Skill | undefined =>
    config.skills.find((s) => s.id === skillId);

  const addCommandAtSlot = (cmd: CommandType, targetSlot: number): boolean => {
    if (phase !== 'strategy') {
      return false;
    }
    const epCost = config.ep.commandCost[cmd];
    if (
      epCost > availableEp ||
      !canFitSequenceInPool([cmd], remainingPool) ||
      !canPlaceAtSlot(itemsA, targetSlot, 1, requiredSlots)
    ) {
      return false;
    }
    onItemsAChange([
      ...itemsA,
      { uid: createSequenceUid(), startSlot: targetSlot, kind: 'command', commandType: cmd },
    ]);
    return true;
  };

  const addSkillAtSlot = (skill: Skill, targetSlot: number): boolean => {
    if (phase !== 'strategy') {
      return false;
    }
    const epCost = getSequenceEpCost(skill.sequence, config) + (skill.epCost ?? 0);
    if (
      skill.mpCost > availableMp ||
      epCost > availableEp ||
      !canFitSequenceInPool(skill.sequence, remainingPool) ||
      !canPlaceAtSlot(itemsA, targetSlot, skill.sequence.length, requiredSlots)
    ) {
      return false;
    }
    onItemsAChange([
      ...itemsA,
      {
        uid: createSequenceUid(),
        startSlot: targetSlot,
        kind: 'skill',
        skillId: skill.id,
        sequence: skill.sequence,
      },
    ]);
    return true;
  };

  const removeItemByUid = (uid: string) => {
    if (phase !== 'strategy') {
      return;
    }
    onItemsAChange(itemsA.filter((item) => item.uid !== uid));
  };

  const evaluateDragTarget = (
    origin: DragOrigin,
    clientX: number,
    clientY: number,
  ): Pick<PointerDragState, 'targetSlot' | 'isRemoveZone' | 'dropMode'> => {
    const trackEl = trackRef.current;
    if (!trackEl) {
      return { targetSlot: null, isRemoveZone: false, dropMode: 'invalid' };
    }
    const rect = trackEl.getBoundingClientRect();

    if (origin.kind === 'sequence' && clientY > rect.bottom + 14) {
      return { targetSlot: null, isRemoveZone: true, dropMode: 'place' };
    }

    const inTrackY = clientY >= rect.top - 28 && clientY <= rect.bottom + 14;
    const inTrackX = clientX >= rect.left - 8 && clientX <= rect.right + 8;
    if (!inTrackY || !inTrackX) {
      return { targetSlot: null, isRemoveZone: false, dropMode: 'invalid' };
    }

    const ratioX = Math.max(0, Math.min(0.999, (clientX - rect.left) / Math.max(1, rect.width)));
    const hoveredSlot = Math.floor(ratioX * requiredSlots);
    const clampedStart = Math.max(0, Math.min(hoveredSlot, requiredSlots - origin.length));

    if (origin.kind === 'sequence') {
      const movingItem = itemsA.find((it) => it.uid === origin.uid);
      if (!movingItem) {
        return { targetSlot: null, isRemoveZone: false, dropMode: 'invalid' };
      }
      const res = resolveSequenceDrop(itemsA, movingItem, clampedStart, requiredSlots);
      return { targetSlot: clampedStart, isRemoveZone: false, dropMode: res.mode };
    }

    const canPlace = canPlaceAtSlot(itemsA, clampedStart, origin.length, requiredSlots);
    return {
      targetSlot: clampedStart,
      isRemoveZone: false,
      dropMode: canPlace ? 'place' : 'invalid',
    };
  };

  const startPointerDrag = (e: ReactPointerEvent<HTMLElement>, origin: DragOrigin) => {
    suppressNextClickRef.current = false;
    if (phase !== 'strategy') {
      return;
    }
    if ((e.target as HTMLElement).closest('[data-remove-btn="true"]')) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      origin,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      hasMoved: false,
      targetSlot: null,
      isRemoveZone: false,
      dropMode: 'invalid',
    });
  };

  const movePointerDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!dragState) {
      return;
    }
    const movedEnough =
      dragState.hasMoved ||
      Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) >= 6;
    if (!movedEnough) {
      return;
    }
    const evaluated = evaluateDragTarget(dragState.origin, e.clientX, e.clientY);
    setDragState({
      ...dragState,
      currentX: e.clientX,
      currentY: e.clientY,
      hasMoved: true,
      ...evaluated,
    });
  };

  const endPointerDrag = () => {
    if (!dragState) {
      return;
    }
    suppressNextClickRef.current = true;
    const { origin, hasMoved, isRemoveZone, targetSlot, dropMode } = dragState;
    setDragState(null);

    if (!hasMoved) {
      if (origin.kind === 'palette-command') {
        const slot = findFirstAvailableSlot(itemsA, 1, requiredSlots);
        if (slot !== null) {
          addCommandAtSlot(origin.commandType, slot);
        }
      } else if (origin.kind === 'palette-skill') {
        const slot = findFirstAvailableSlot(itemsA, origin.skill.sequence.length, requiredSlots);
        if (slot !== null) {
          addSkillAtSlot(origin.skill, slot);
        }
      }
      return;
    }

    if (origin.kind === 'sequence') {
      if (isRemoveZone) {
        removeItemByUid(origin.uid);
        return;
      }
      if (targetSlot !== null && dropMode !== 'invalid') {
        const movingItem = itemsA.find((it) => it.uid === origin.uid);
        if (movingItem) {
          const res = resolveSequenceDrop(itemsA, movingItem, targetSlot, requiredSlots);
          if (res.nextItems) {
            onItemsAChange(res.nextItems);
          }
        }
      }
      return;
    }

    if (targetSlot !== null && dropMode === 'place') {
      if (origin.kind === 'palette-command') {
        addCommandAtSlot(origin.commandType, targetSlot);
      } else if (origin.kind === 'palette-skill') {
        addSkillAtSlot(origin.skill, targetSlot);
      }
    }
  };

  // 建立我方 6 格單行顯示節點
  const playerSlotNodes: ReactNode[] = [];
  if (phase === 'strategy') {
    const byStart = new Map<number, SequenceItem>();
    for (const item of itemsA) {
      byStart.set(item.startSlot, item);
    }
    let cursor = 0;
    while (cursor < requiredSlots) {
      const item = byStart.get(cursor);
      if (item) {
        const slotCount = getItemSlotCount(item);
        const itemEnd = item.startSlot + slotCount - 1;
        const isDraggingSelf =
          dragState?.hasMoved &&
          dragState.origin.kind === 'sequence' &&
          dragState.origin.uid === item.uid;
        const isSwapTarget =
          dragState?.hasMoved &&
          !dragState.isRemoveZone &&
          dragState.targetSlot !== null &&
          dragState.dropMode === 'swap' &&
          !isDraggingSelf &&
          dragState.targetSlot <= itemEnd &&
          dragState.targetSlot + dragState.origin.length - 1 >= item.startSlot;
        const isInvalidTarget =
          dragState?.hasMoved &&
          !dragState.isRemoveZone &&
          dragState.targetSlot !== null &&
          dragState.dropMode === 'invalid' &&
          !isDraggingSelf &&
          dragState.targetSlot <= itemEnd &&
          dragState.targetSlot + dragState.origin.length - 1 >= item.startSlot;

        const highlightClass = isSwapTarget
          ? 'ring-2 ring-amber-300'
          : isInvalidTarget
            ? 'ring-2 ring-red-500'
            : '';

        if (item.kind === 'command') {
          playerSlotNodes.push(
            <div
              key={item.uid}
              onPointerDown={(e) =>
                startPointerDrag(e, {
                  kind: 'sequence',
                  uid: item.uid,
                  length: 1,
                  isSkill: false,
                  label: getCommandText(item.commandType),
                })
              }
              onPointerMove={movePointerDrag}
              onPointerUp={endPointerDrag}
              onPointerCancel={() => setDragState(null)}
              style={{ gridColumn: 'span 1' }}
              className={`relative flex h-12 touch-none flex-col items-center justify-center rounded-md border-2 ${
                COMMAND_COLOR_CLASSES[item.commandType]
              } ${isDraggingSelf ? 'scale-95 opacity-40' : ''} ${highlightClass}`}
            >
              <button
                type="button"
                data-remove-btn="true"
                onClick={(e) => {
                  e.stopPropagation();
                  removeItemByUid(item.uid);
                }}
                className="absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-red-400 bg-slate-950 text-sm leading-none text-red-400"
                title="移除"
              >
                ×
              </button>
              <CommandLucideIcon commandType={item.commandType} className="h-4 w-4" />
              <CommandLabel commandType={item.commandType} />
            </div>,
          );
        } else {
          const skill = findSkill(item.skillId);
          playerSlotNodes.push(
            <div
              key={item.uid}
              onPointerDown={(e) =>
                startPointerDrag(e, {
                  kind: 'sequence',
                  uid: item.uid,
                  length: slotCount,
                  isSkill: true,
                  label: skill?.name ?? item.skillId,
                })
              }
              onPointerMove={movePointerDrag}
              onPointerUp={endPointerDrag}
              onPointerCancel={() => setDragState(null)}
              style={{ gridColumn: `span ${slotCount}` }}
              className={`relative flex h-12 touch-none flex-col rounded-md border-2 p-0.5 ${SKILL_COLOR_CLASS} ${
                isDraggingSelf ? 'scale-95 opacity-40' : ''
              } ${highlightClass}`}
            >
              <button
                type="button"
                data-remove-btn="true"
                onClick={(e) => {
                  e.stopPropagation();
                  removeItemByUid(item.uid);
                }}
                className="absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-red-400 bg-slate-950 text-sm leading-none text-red-400"
                title="移除招式"
              >
                ×
              </button>
              <div className="truncate pr-4 pl-0.5 font-mono text-sm leading-none text-cmd-skill">
                ✦{skill?.name ?? item.skillId}
              </div>
              <div className="mt-0.5 grid flex-1 grid-cols-2 gap-0.5">
                {item.sequence.map((seqCmd, seqIdx) => (
                  <div
                    key={`${item.uid}-${seqIdx}`}
                    className={`flex items-center justify-center rounded border ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                  >
                    <span className="text-xs leading-none">{getCommandShortText(seqCmd)}</span>
                  </div>
                ))}
              </div>
            </div>,
          );
        }
        cursor += slotCount;
        continue;
      }

      const slotIdx = cursor;
      const inPreview =
        dragState?.hasMoved &&
        !dragState.isRemoveZone &&
        dragState.targetSlot !== null &&
        slotIdx >= dragState.targetSlot &&
        slotIdx < dragState.targetSlot + dragState.origin.length;

      playerSlotNodes.push(
        <div
          key={`p-empty-${slotIdx}`}
          className={`flex h-12 items-center justify-center rounded-md border border-dashed text-sm ${
            inPreview
              ? dragState.dropMode === 'invalid'
                ? 'border-red-500 bg-red-500/25 text-red-300'
                : dragState.origin.isSkill
                  ? 'border-cmd-skill bg-cmd-skill/25 text-slate-100'
                  : 'border-sky-400 bg-sky-400/25 text-sky-200'
              : 'border-slate-600/80 bg-slate-950/60 text-slate-500'
          }`}
        >
          {inPreview ? (dragState.dropMode === 'invalid' ? '不可' : '放') : '空'}
        </div>,
      );
      cursor += 1;
    }
  } else if (player.plan) {
    const roundEvents = events.filter((ev) => ev.roundNumber === roundNumber);
    const lastRoundEv = roundEvents.length > 0 ? roundEvents[roundEvents.length - 1] : null;
    const resolvedSlotIdx = lastRoundEv?.slotIndex ?? null;
    const revealOnly = phase === 'clash' && clashSubStep === 'command' && animBeat === 'reveal';
    const inSkillStep = phase === 'clash' && clashSubStep === 'skill';

    const cmdOutcomeA = new Map<number, boolean>();
    const triggeredSkillByStartA = new Map<
      number,
      (typeof roundEvents)[number]['fighters']['playerA']['skillEvaluations'][number]
    >();
    const interruptedSlotsA = new Set<number>();

    for (const ev of roundEvents) {
      const isCurrent = ev.slotIndex === resolvedSlotIdx;
      if (phase === 'finished' || !isCurrent || !revealOnly) {
        cmdOutcomeA.set(ev.slotIndex, ev.fighters.playerA.commandSucceeded);
      }
      for (const sk of ev.fighters.playerA.skillEvaluations) {
        const showSkill =
          phase === 'finished' || !isCurrent || (sk.triggered ? inSkillStep : !revealOnly);
        if (showSkill) {
          if (sk.triggered) {
            triggeredSkillByStartA.set(sk.startSlot, sk);
          } else {
            for (let s = sk.startSlot; s <= sk.endSlot; s += 1) {
              interruptedSlotsA.add(s);
            }
          }
        }
      }
    }

    let pCursor = 0;
    while (pCursor < player.plan.commands.length) {
      const triggeredSk = triggeredSkillByStartA.get(pCursor);
      if (triggeredSk) {
        const span = triggeredSk.endSlot - triggeredSk.startSlot + 1;
        const slice = player.plan.commands.slice(pCursor, pCursor + span);
        playerSlotNodes.push(
          <div
            key={`p-sk-${triggeredSk.reservationId}-${triggeredSk.startSlot}`}
            style={{ gridColumn: `span ${span}` }}
            className="flex h-8 flex-col rounded border-2 border-amber-300 bg-purple-950/75 px-0.5 py-0.2 shadow-[0_0_10px_rgba(251,191,36,0.45)]"
          >
            <div className="truncate font-mono text-[10px] leading-none text-amber-200">
              ✦{triggeredSk.skillName}
            </div>
            <div
              className="mt-0.5 grid flex-1 gap-0.5"
              style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
            >
              {slice.map((c) => {
                const cmdSuccess = cmdOutcomeA.get(c.slotIndex);
                const isActive = phase === 'clash' && c.slotIndex === resolvedSlotIdx;
                return (
                  <div
                    key={`p-sk-cmd-${c.slotIndex}`}
                    className={`flex items-center justify-center rounded border ${
                      COMMAND_COLOR_CLASSES[c.commandType]
                    } ${
                      cmdSuccess === true
                        ? 'brightness-115 ring-1 ring-white/80'
                        : cmdSuccess === false
                          ? 'opacity-35 grayscale-[40%]'
                          : ''
                    } ${isActive ? 'ring-2 ring-amber-300' : ''}`}
                  >
                    <span className="text-[11px] leading-none">
                      {getCommandSingleCharText(c.commandType)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>,
        );
        pCursor += span;
        continue;
      }

      const cmd = player.plan.commands[pCursor];
      const isActive = phase === 'clash' && cmd.slotIndex === resolvedSlotIdx;
      const cmdSuccess = cmdOutcomeA.get(cmd.slotIndex);
      const isInterrupted = interruptedSlotsA.has(cmd.slotIndex);

      playerSlotNodes.push(
        <div
          key={`p-locked-${cmd.slotIndex}`}
          className={`flex h-8 items-center justify-center gap-0.5 rounded border transition-all duration-200 ${
            COMMAND_COLOR_CLASSES[cmd.commandType]
          } ${
            cmdSuccess === true
              ? 'brightness-115 ring-1 ring-white/80 shadow-[0_0_8px_rgba(255,255,255,0.35)]'
              : cmdSuccess === false
                ? 'opacity-35 grayscale-[40%]'
                : ''
          } ${
            isInterrupted
              ? 'ring-1 ring-red-500/80'
              : cmd.isUsedBySkill
                ? 'ring-1 ring-cmd-skill'
                : ''
          } ${isActive ? 'scale-105 ring-2 ring-amber-300' : ''}`}
        >
          <CommandLucideIcon commandType={cmd.commandType} className="h-3 w-3 shrink-0" />
          <span className="text-xs leading-none">{getCommandSingleCharText(cmd.commandType)}</span>
        </div>,
      );
      pCursor += 1;
    }
  }

  const currentRoundEvents = events.filter((ev) => ev.roundNumber === roundNumber);
  const latestRoundEvent: BattleEvent | null =
    currentRoundEvents.length > 0 ? currentRoundEvents[currentRoundEvents.length - 1] : null;

  const names: Readonly<Record<PlayerSide, string>> = {
    playerA: player.character.name,
    playerB: enemy.character.name,
  };

  const triggeredSkillsInStep = latestRoundEvent
    ? [
        ...latestRoundEvent.fighters.playerA.skillEvaluations
          .filter((s) => s.triggered)
          .map((s) => ({ side: 'playerA' as const, name: names.playerA, skillName: s.skillName })),
        ...latestRoundEvent.fighters.playerB.skillEvaluations
          .filter((s) => s.triggered)
          .map((s) => ({ side: 'playerB' as const, name: names.playerB, skillName: s.skillName })),
      ]
    : [];
  const hasTriggeredSkillInStep = triggeredSkillsInStep.length > 0;
  const isShowingSkillStep =
    phase === 'clash' && clashSubStep === 'skill' && hasTriggeredSkillInStep;
  const isRoundFinishedInClash =
    phase === 'clash' &&
    (battleState.currentSlotIndex >= battleState.totalSlots ||
      battleState.outcome.status !== 'in_progress');
  const isReadyToEndRound =
    isRoundFinishedInClash &&
    animBeat === 'impact' &&
    (!hasTriggeredSkillInStep || clashSubStep === 'skill');

  const handleNextStep = () => {
    if (phase !== 'clash') {
      return;
    }
    if (latestRoundEvent !== null && animBeat === 'reveal') {
      setAnimBeat('impact');
      return;
    }
    if (clashSubStep === 'command' && hasTriggeredSkillInStep) {
      setClashSubStep('skill');
      setAnimBeat('reveal');
      return;
    }
    setClashSubStep('command');
    setAnimBeat('reveal');
    onStepClash();
  };
  useEffect(() => {
    handleNextStepRef.current = handleNextStep;
  });

  const enemyEventData = latestRoundEvent?.fighters.playerB ?? null;
  const playerEventData = latestRoundEvent?.fighters.playerA ?? null;

  const skillDamageToEnemy = playerEventData
    ? sumTriggeredSkillBonusDamage(playerEventData.skillEvaluations)
    : 0;
  const skillDamageToPlayer = enemyEventData
    ? sumTriggeredSkillBonusDamage(enemyEventData.skillEvaluations)
    : 0;
  const playerRestorePopups = playerEventData
    ? collectSkillRestorePopups(playerEventData.skillEvaluations)
    : { hpHeal: 0, extraLabels: [] };
  const enemyRestorePopups = enemyEventData
    ? collectSkillRestorePopups(enemyEventData.skillEvaluations)
    : { hpHeal: 0, extraLabels: [] };

  const commandDamageToEnemy = enemyEventData?.damageTaken.finalDamage ?? 0;
  const commandDamageToPlayer = playerEventData?.damageTaken.finalDamage ?? 0;

  const isCommandReveal = phase === 'clash' && !isShowingSkillStep && animBeat === 'reveal';
  const isCommandImpact = phase === 'clash' && !isShowingSkillStep && animBeat === 'impact';
  const isCenterClashVfx =
    isCommandImpact &&
    ((latestRoundEvent?.interactionType === 'attack_vs_attack' &&
      latestRoundEvent.attributeMatchupForPlayerA === 'same') ||
      latestRoundEvent?.interactionType === 'break_vs_break');
  const isSkillCast = isShowingSkillStep && animBeat === 'reveal';
  const isSkillImpact = isShowingSkillStep && animBeat === 'impact';
  const isHitReady =
    (isCommandImpact || isSkillImpact) &&
    currentImpactKey !== null &&
    hitReadyKey === currentImpactKey;
  const isBreakSuccessImpact =
    isHitReady && isCommandImpact && latestRoundEvent?.interactionType === 'defend_vs_break';
  const breakBonusLabel =
    config.damage.defendVsBreakGeneralAtkMultiplier !== 1
      ? `破防加成 ×${config.damage.defendVsBreakGeneralAtkMultiplier}!`
      : '破防加成!';
  const stageVfx = resolveActiveStageVfx({
    playerEvaluations: playerEventData?.skillEvaluations ?? [],
    enemyEvaluations: enemyEventData?.skillEvaluations ?? [],
    beat: isSkillCast ? 'reveal' : isSkillImpact ? 'impact' : null,
  });
  const renderStageVfx = (effects: readonly ActiveStageVfx[]) =>
    effects.map((vfx) => (
      <SpriteEffect
        key={vfx.key}
        src={vfx.src}
        frames={vfx.frames}
        columns={vfx.columns}
        rows={vfx.rows}
        frameSequence={vfx.frameSequence}
        fps={vfx.fps}
        size={vfx.size ?? (phase === 'clash' ? 112 : 80)}
        className={`absolute inset-0 z-20 m-auto ${vfx.className ?? ''}`}
      />
    ));

  const displayedEnemyHp =
    phase !== 'clash' || !enemyEventData
      ? enemy.hp
      : isCommandReveal || (isCommandImpact && !isHitReady)
        ? enemyEventData.before.hp
        : isCommandImpact || isSkillCast || (isSkillImpact && !isHitReady)
          ? Math.max(0, enemyEventData.before.hp - commandDamageToEnemy)
          : enemy.hp;

  const displayedPlayerHp =
    phase !== 'clash' || !playerEventData
      ? player.hp
      : isCommandReveal || (isCommandImpact && !isHitReady)
        ? playerEventData.before.hp
        : isCommandImpact || isSkillCast || (isSkillImpact && !isHitReady)
          ? Math.max(0, playerEventData.before.hp - commandDamageToPlayer)
          : player.hp;

  const displayedEnemyRp =
    phase === 'clash' && enemyEventData && isCommandReveal ? enemyEventData.before.rp : enemy.rp;
  const displayedPlayerRp =
    phase === 'clash' && playerEventData && isCommandReveal ? playerEventData.before.rp : player.rp;
  const isEnemyWeakened = displayedEnemyRp === 0;
  const isPlayerWeakened = displayedPlayerRp === 0;

  // 產生交鋒階段下方旁白文字：區分「揭曉／傷害」與「招式施放／傷害」時間差
  const clashNarrationLines: readonly ReactNode[] = (() => {
    if (!latestRoundEvent) {
      return [`第 ${roundNumber} 回合交鋒開始！請點擊「下一步」揭曉行動 1。`];
    }
    const stepPrefix = `【行動 ${latestRoundEvent.slotIndex + 1}】`;
    const a = latestRoundEvent.fighters.playerA;
    const b = latestRoundEvent.fighters.playerB;

    if (isShowingSkillStep) {
      if (isSkillCast) {
        return triggeredSkillsInStep.map(
          (s) => `${stepPrefix}✦ ${s.name} 施放招式【${s.skillName}】…`,
        );
      }
      const lines = triggeredSkillsInStep.map(
        (s) => `${stepPrefix}✦ ${s.name} 成功發動【${s.skillName}】！`,
      );
      if (skillDamageToEnemy > 0) {
        lines.push(`對 ${names.playerB} 造成 ${skillDamageToEnemy} 點招式傷害！`);
      }
      if (skillDamageToPlayer > 0) {
        lines.push(`對 ${names.playerA} 造成 ${skillDamageToPlayer} 點招式傷害！`);
      }
      for (const sideData of [
        { name: names.playerA, evals: a.skillEvaluations },
        { name: names.playerB, evals: b.skillEvaluations },
      ]) {
        for (const ev of sideData.evals) {
          if (!ev.triggered) continue;
          for (const ef of ev.appliedEffects) {
            if (ef.type === 'restore_hp') lines.push(`${sideData.name} HP +${ef.amount}！`);
            else if (ef.type === 'restore_rp') lines.push(`${sideData.name} RP +${ef.amount}！`);
            else if (ef.type === 'restore_ep') lines.push(`${sideData.name} EP +${ef.amount}！`);
            else if (ef.type === 'restore_mp') lines.push(`${sideData.name} MP +${ef.amount}！`);
            else if (ef.type === 'grant_mind_eye') lines.push(`${sideData.name} 進入心眼狀態！`);
          }
        }
      }
      return lines;
    }

    if (isCommandReveal) {
      return [
        <>
          {stepPrefix}指令揭曉：{names.playerB}
          <CommandBadge commandType={b.commandType} /> VS {names.playerA}
          <CommandBadge commandType={a.commandType} />！
        </>,
      ];
    }

    return buildCommandClashNarrationLines(latestRoundEvent, names);
  })();

  const enemyTriggeredSkill = triggeredSkillsInStep.some((s) => s.side === 'playerB');
  const playerTriggeredSkill = triggeredSkillsInStep.some((s) => s.side === 'playerA');

  const getAttackActionByCommand = (cmd: CommandType): SoldierAction => {
    if (cmd === 'AW') return 'attack_water';
    if (cmd === 'AF') return 'attack_fire';
    if (cmd === 'AE') return 'attack_earth';
    return 'attack_water';
  };

  const resolveFighterSoldierAction = (params: {
    readonly displayedHp: number;
    readonly triggeredSkill: boolean;
    readonly skillDamageTaken: number;
    readonly commandDamageTaken: number;
    readonly eventData: typeof playerEventData;
  }): SoldierAction => {
    if (params.displayedHp <= 0 && (phase === 'finished' || isHitReady)) {
      return 'death';
    }
    if (isSkillCast && params.triggeredSkill && params.eventData) {
      return getAttackActionByCommand(params.eventData.commandType);
    }
    if (isSkillImpact && isHitReady && params.skillDamageTaken > 0) {
      return 'hurt';
    }
    if (isCommandImpact && params.eventData) {
      if (isHitReady && params.commandDamageTaken > 0) {
        return 'hurt';
      }
      if (params.eventData.commandType === 'D' && params.eventData.commandSucceeded) {
        return 'block';
      }
      if (
        params.eventData.commandType === 'AW' ||
        params.eventData.commandType === 'AF' ||
        params.eventData.commandType === 'AE'
      ) {
        return getAttackActionByCommand(params.eventData.commandType);
      }
      if (params.eventData.commandType === 'B') {
        return 'attack_earth';
      }
    }
    return 'idle';
  };

  const enemySoldierAction = resolveFighterSoldierAction({
    displayedHp: displayedEnemyHp,
    triggeredSkill: enemyTriggeredSkill,
    skillDamageTaken: skillDamageToEnemy,
    commandDamageTaken: commandDamageToEnemy,
    eventData: enemyEventData,
  });
  const enemyActionKey = `enemy-${roundNumber}-${latestRoundEvent?.slotIndex ?? 'idle'}-${clashSubStep}-${animBeat}-${enemySoldierAction}`;

  const playerSoldierAction = resolveFighterSoldierAction({
    displayedHp: displayedPlayerHp,
    triggeredSkill: playerTriggeredSkill,
    skillDamageTaken: skillDamageToPlayer,
    commandDamageTaken: commandDamageToPlayer,
    eventData: playerEventData,
  });
  const playerActionKey = `player-${roundNumber}-${latestRoundEvent?.slotIndex ?? 'idle'}-${clashSubStep}-${animBeat}-${playerSoldierAction}`;

  const enemyAnimClass =
    isHitReady &&
    ((isSkillImpact && skillDamageToEnemy > 0) || (isCommandImpact && commandDamageToEnemy > 0))
      ? 'animate-hit-shake'
      : '';

  const playerAnimClass =
    isHitReady &&
    ((isSkillImpact && skillDamageToPlayer > 0) || (isCommandImpact && commandDamageToPlayer > 0))
      ? 'animate-hit-shake'
      : '';

  return (
    <div
      ref={containerRef}
      className={`mx-auto flex h-dvh w-full max-w-[440px] flex-col gap-1.5 overflow-hidden overscroll-none bg-[#070b1a] p-2 text-sm text-slate-100 select-none ${
        isBreakSuccessImpact ? 'animate-screen-shake' : ''
      }`}
    >
      {/* 1. 頂部 HUD */}
      <header className="flex shrink-0 items-center justify-between gap-1 px-0.5">
        <div className="flex items-center">
          <span className="text-sm text-slate-100">
            第 {roundNumber} 回合｜
            {phase === 'strategy' ? '謀略階段' : phase === 'clash' ? '交鋒階段' : '結束'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setModalMode('log')}
            className="cursor-pointer rounded border border-slate-500 bg-slate-900 px-2 py-0.5 text-sm text-slate-200 hover:border-slate-300"
          >
            紀錄
          </button>
          <button
            type="button"
            onClick={() => setModalMode('config')}
            className="cursor-pointer rounded border border-slate-500 bg-slate-900 px-2 py-0.5 text-sm text-slate-200 hover:border-slate-300"
          >
            設定
          </button>
          <button
            type="button"
            onClick={onReset}
            className="cursor-pointer rounded border border-red-500/60 bg-red-950/50 px-2 py-0.5 text-sm text-red-200 hover:border-red-400"
          >
            重設
          </button>
        </div>
      </header>

      {/* 2. 中央舞台：左上角敵方精簡血條＋眼睛情資、左敵右我、中間「交鋒！」 */}
      <section className="relative flex min-h-0 flex-1 flex-col justify-between rounded-lg border-2 border-slate-400/70 bg-slate-950 p-2">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-md">
          <img
            src={resolveStageBackground(config.location).imageSrc}
            alt={resolveStageBackground(config.location).label}
            className={`h-full w-full origin-bottom object-cover object-bottom transition-transform duration-300 ease-out ${
              phase === 'clash' ? 'scale-120' : 'scale-100'
            }`}
          />
        </div>

        {/* 舞台頂部：非交鋒階段顯示敵方精簡 HUD，交鋒階段顯示招式發動或指令揭曉 */}
        <div className="relative z-20 flex flex-col gap-1.5">
          {phase !== 'clash' && (
            <div className="flex items-start justify-between gap-2">
              <div className="w-full max-w-[225px] px-0.5 py-0.5">
                <div className="mb-1 flex items-center gap-1.5">
                  <span className="truncate text-rose-100 [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_4px_rgba(0,0,0,0.9)]">
                    {enemy.character.name}
                  </span>
                  {phase === 'strategy' && (
                    <button
                      ref={eyeBtnRef}
                      type="button"
                      onClick={() => setShowEnemyIntel((prev) => !prev)}
                      className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-purple-300/85 bg-purple-950/90 text-purple-100 shadow-md transition-transform hover:scale-105 active:scale-95"
                      title="點擊查看敵方完整狀態、指令與招式情報"
                      aria-label="查看敵方情報"
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <FighterHpRpBar
                  hp={displayedEnemyHp}
                  maxHp={enemy.character.stats.hp}
                  rp={displayedEnemyRp}
                  maxRp={enemy.character.stats.rp}
                />
                {phase === 'strategy' && isEnemyWeakened && (
                  <div className="mt-1">
                    <span className="inline-block rounded border border-red-400/75 bg-red-950/90 px-1.5 py-0.5 text-[11px] leading-none text-red-200 shadow-sm">
                      虛弱
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {phase === 'clash' && latestRoundEvent && (
            <div className="flex justify-center">
              {isShowingSkillStep ? (
                <div
                  key={`skill-spot-${latestRoundEvent.slotIndex}`}
                  className="animate-clash-flip flex flex-col items-center gap-1 text-center [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.9)]"
                >
                  <span className="text-xs tracking-wider text-amber-300">✦ 招式發動</span>
                  {triggeredSkillsInStep.map((s) => (
                    <span key={`spot-sk-${s.side}-${s.skillName}`} className="text-sm text-white">
                      {s.name} 施展【{s.skillName}】
                    </span>
                  ))}
                </div>
              ) : (
                <div
                  key={`clash-spot-${latestRoundEvent.slotIndex}`}
                  className="flex items-center gap-2"
                >
                  <div
                    className={`${
                      isCommandReveal && enemyIntel.slots[latestRoundEvent.slotIndex] === null
                        ? 'animate-clash-flip'
                        : ''
                    } card-flip-3d relative h-12 min-w-[68px]`}
                  >
                    <div className="card-face-back absolute inset-0 flex items-center justify-center rounded-md border-2 border-slate-500/90 bg-slate-900 font-mono text-base text-slate-300 shadow-md">
                      ?
                    </div>
                    <div
                      className={`card-face-front absolute inset-0 flex flex-col items-center justify-center gap-0.5 rounded-md border-2 px-1.5 shadow-md ${
                        COMMAND_CLASH_CARD_CLASSES[latestRoundEvent.fighters.playerB.commandType]
                      } ${
                        isCommandImpact
                          ? latestRoundEvent.fighters.playerB.attackSucceeded
                            ? 'ring-2 ring-amber-300'
                            : latestRoundEvent.fighters.playerA.attackSucceeded
                              ? 'opacity-60'
                              : ''
                          : ''
                      }`}
                    >
                      <CommandLucideIcon
                        commandType={latestRoundEvent.fighters.playerB.commandType}
                        className="h-4 w-4"
                      />
                      <CommandLabel commandType={latestRoundEvent.fighters.playerB.commandType} />
                    </div>
                  </div>

                  <span className="font-mono text-sm text-amber-300 [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.9)]">
                    VS
                  </span>

                  <div
                    className={`flex h-12 min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-md border-2 px-1.5 shadow-md ${
                      COMMAND_CLASH_CARD_CLASSES[latestRoundEvent.fighters.playerA.commandType]
                    } ${
                      isCommandImpact
                        ? latestRoundEvent.fighters.playerA.attackSucceeded
                          ? 'ring-2 ring-amber-300'
                          : latestRoundEvent.fighters.playerB.attackSucceeded
                            ? 'opacity-60'
                            : ''
                        : ''
                    }`}
                  >
                    <CommandLucideIcon
                      commandType={latestRoundEvent.fighters.playerA.commandType}
                      className="h-4 w-4"
                    />
                    <CommandLabel commandType={latestRoundEvent.fighters.playerA.commandType} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {phase === 'finished' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 px-4">
            <div className="pixel-banner px-4 py-1.5 text-center font-mono text-sm tracking-wider text-amber-300">
              {outcome.status === 'winner'
                ? `★ 勝利者：${names[outcome.winner]} ★`
                : '★ 勝負未定（雙方 HP 歸零） ★'}
            </div>
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                setClashSubStep('command');
                setAnimBeat('impact');
                onReset();
              }}
              className="pixel-btn-rematch pointer-events-auto min-w-[96px] cursor-pointer px-4 py-1.5 font-mono text-base tracking-wider"
            >
              ▸ 再戰
            </button>
          </div>
        )}

        <div className="relative z-10 mb-1 flex items-end justify-between gap-2 px-1">
          {/* 左側：敵方角色（水平翻轉朝右面對我方）＋受擊／動作動畫 */}
          <div className="relative flex w-24 shrink-0 flex-col items-center">
            <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 flex -translate-x-1/2 flex-col items-center gap-0.5 whitespace-nowrap">
              {isHitReady && isCommandImpact && enemyEventData && commandDamageToEnemy > 0 && (
                <div className="animate-damage-float flex flex-col items-center gap-0.5">
                  {isBreakSuccessImpact && (
                    <span className="rounded bg-purple-500 px-1.5 py-0.2 font-mono text-[11px] text-white shadow">
                      {breakBonusLabel}
                    </span>
                  )}
                  {enemyEventData.damageTaken.criticalHitApplied && (
                    <span className="rounded bg-rose-600 px-1.5 py-0.2 font-mono text-[11px] text-white shadow">
                      暴擊 ×{config.damage.critDamageMultiplier}!
                    </span>
                  )}
                  {enemyEventData.damageTaken.rpZeroMultiplierApplied && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.2 font-mono text-[11px] text-slate-950 shadow">
                      虛弱 ×1.5!
                    </span>
                  )}
                  <span className="font-mono text-xl text-red-400 [-webkit-text-stroke:1px_#450a0a] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                    -{commandDamageToEnemy}
                  </span>
                </div>
              )}
              {isHitReady && isSkillImpact && skillDamageToEnemy > 0 && (
                <div className="animate-damage-float flex flex-col items-center gap-0.5">
                  <span className="font-mono text-xl text-red-400 [-webkit-text-stroke:1px_#450a0a] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                    -{skillDamageToEnemy}
                  </span>
                </div>
              )}
              {isHitReady &&
                isSkillImpact &&
                (enemyRestorePopups.hpHeal > 0 || enemyRestorePopups.extraLabels.length > 0) && (
                  <div className="animate-damage-float flex flex-col items-center gap-0.5">
                    {enemyRestorePopups.hpHeal > 0 && (
                      <span className="font-mono text-xl text-emerald-400 [-webkit-text-stroke:1px_#052e16] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                        +{enemyRestorePopups.hpHeal}
                      </span>
                    )}
                    {enemyRestorePopups.extraLabels.map((lbl) => (
                      <span
                        key={`enemy-restore-${lbl}`}
                        className="rounded bg-emerald-950/90 px-1.5 font-mono text-xs text-emerald-300 shadow"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}
              {isHitReady && isCommandImpact && enemyEventData && enemyEventData.rpDelta < 0 && (
                <span className="animate-damage-float rounded bg-amber-950/90 px-1.5 font-mono text-xs text-amber-300">
                  {enemyEventData.rpDelta} RP
                </span>
              )}
            </div>
            <div className={`relative ${enemyAnimClass}`}>
              <div
                className={isEnemyWeakened && displayedEnemyHp > 0 ? 'animate-weakened-pulse' : ''}
              >
                <SoldierSprite
                  action={enemySoldierAction}
                  actionKey={enemyActionKey}
                  isClash={phase === 'clash'}
                  facing="right"
                  ariaLabel="敵方角色"
                />
              </div>
              {renderStageVfx(stageVfx.playerB)}
            </div>
            {phase === 'clash' && (
              <div className="mt-1 w-24">
                <FighterHpRpBar
                  hp={displayedEnemyHp}
                  maxHp={enemy.character.stats.hp}
                  rp={displayedEnemyRp}
                  maxRp={enemy.character.stats.rp}
                  compact
                />
              </div>
            )}
          </div>

          {/* 雙方正中間：謀略顯示「交鋒」 */}
          <div className="mb-1 flex flex-col items-center gap-1.5">
            {phase === 'strategy' && (
              <button
                type="button"
                aria-disabled={!previewPlanA.isValid}
                onClick={() => {
                  if (!previewPlanA.isValid) {
                    const placedCount = placedCommands.length;
                    const needsMoreSlots =
                      placedCount < requiredSlots ||
                      previewPlanA.validationErrors.some((e) => e.code === 'INVALID_SLOT_COUNT');
                    const reason = needsMoreSlots
                      ? `要選滿 ${requiredSlots} 個指令才能進行交鋒（目前已選 ${placedCount}/${requiredSlots}）`
                      : (previewPlanA.validationErrors[0]?.message ??
                        '目前指令配置無效，無法進行交鋒');
                    showToast(reason);
                    return;
                  }
                  setIsAutoPlaying(false);
                  setClashSubStep('command');
                  setAnimBeat('reveal');
                  onStartClash();
                }}
                className={`btn-clash-gold flex h-[72px] w-[72px] flex-col items-center justify-center gap-0.5 rounded-full text-sm tracking-wider transition-all ${
                  previewPlanA.isValid
                    ? 'cursor-pointer hover:brightness-110 active:scale-95'
                    : 'cursor-not-allowed opacity-45'
                }`}
              >
                <Swords className="h-5 w-5" aria-hidden="true" />
                <span>交鋒</span>
              </button>
            )}
          </div>

          {/* 雙方正中間：同屬性攻擊或破防對破防碰撞動畫 */}
          {isCenterClashVfx && latestRoundEvent && (
            <div className="pointer-events-none absolute inset-x-0 bottom-10 z-20 flex justify-center">
              <SpriteEffect
                key={`center-clash-${roundNumber}-${latestRoundEvent.slotIndex}`}
                src={SAME_ELEMENT_CLASH_VFX.src}
                frames={SAME_ELEMENT_CLASH_VFX.frames}
                columns={SAME_ELEMENT_CLASH_VFX.columns}
                rows={SAME_ELEMENT_CLASH_VFX.rows}
                fps={playbackSpeed === 2 ? 24 : SAME_ELEMENT_CLASH_VFX.fps}
                size={SAME_ELEMENT_CLASH_VFX.size}
              />
            </div>
          )}

          {/* 右側：我方角色（水平翻轉朝左面對敵方）＋受擊／動作動畫 */}
          <div className="relative flex w-24 shrink-0 flex-col items-center">
            <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 flex -translate-x-1/2 flex-col items-center gap-0.5 whitespace-nowrap">
              {isHitReady && isCommandImpact && playerEventData && commandDamageToPlayer > 0 && (
                <div className="animate-damage-float flex flex-col items-center gap-0.5">
                  {isBreakSuccessImpact && (
                    <span className="rounded bg-purple-500 px-1.5 py-0.2 font-mono text-[11px] text-white shadow">
                      {breakBonusLabel}
                    </span>
                  )}
                  {playerEventData.damageTaken.criticalHitApplied && (
                    <span className="rounded bg-rose-600 px-1.5 py-0.2 font-mono text-[11px] text-white shadow">
                      暴擊 ×{config.damage.critDamageMultiplier}!
                    </span>
                  )}
                  {playerEventData.damageTaken.rpZeroMultiplierApplied && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.2 font-mono text-[11px] text-slate-950 shadow">
                      虛弱 ×1.5!
                    </span>
                  )}
                  <span className="font-mono text-xl text-red-400 [-webkit-text-stroke:1px_#450a0a] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                    -{commandDamageToPlayer}
                  </span>
                </div>
              )}
              {isHitReady && isSkillImpact && skillDamageToPlayer > 0 && (
                <div className="animate-damage-float flex flex-col items-center gap-0.5">
                  <span className="font-mono text-xl text-red-400 [-webkit-text-stroke:1px_#450a0a] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                    -{skillDamageToPlayer}
                  </span>
                </div>
              )}
              {isHitReady &&
                isSkillImpact &&
                (playerRestorePopups.hpHeal > 0 || playerRestorePopups.extraLabels.length > 0) && (
                  <div className="animate-damage-float flex flex-col items-center gap-0.5">
                    {playerRestorePopups.hpHeal > 0 && (
                      <span className="font-mono text-xl text-emerald-400 [-webkit-text-stroke:1px_#052e16] [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_6px_rgba(0,0,0,0.95)]">
                        +{playerRestorePopups.hpHeal}
                      </span>
                    )}
                    {playerRestorePopups.extraLabels.map((lbl) => (
                      <span
                        key={`player-restore-${lbl}`}
                        className="rounded bg-emerald-950/90 px-1.5 font-mono text-xs text-emerald-300 shadow"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}
              {isHitReady && isCommandImpact && playerEventData && playerEventData.rpDelta < 0 && (
                <span className="animate-damage-float rounded bg-amber-950/90 px-1.5 font-mono text-xs text-amber-300">
                  {playerEventData.rpDelta} RP
                </span>
              )}
            </div>
            <div className={`relative ${playerAnimClass}`}>
              <div
                className={
                  isPlayerWeakened && displayedPlayerHp > 0 ? 'animate-weakened-pulse' : ''
                }
              >
                <SoldierSprite
                  action={playerSoldierAction}
                  actionKey={playerActionKey}
                  isClash={phase === 'clash'}
                />
              </div>
              {renderStageVfx(stageVfx.playerA)}
            </div>
            {phase === 'clash' && (
              <div className="mt-1 w-24">
                <FighterHpRpBar
                  hp={displayedPlayerHp}
                  maxHp={player.character.stats.hp}
                  rp={displayedPlayerRp}
                  maxRp={player.character.stats.rp}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. 中下方：雙方指令順序上下疊加（交鋒階段精簡為時間軸條以放大舞台；結束階段隱藏） */}
      {phase !== 'finished' && (
        <section
          className={`wood-bg-panel shrink-0 ${phase === 'clash' ? 'flex flex-col gap-1' : ''}`}
        >
          {phase === 'strategy' && (
            <div className="mb-1 flex items-center justify-between px-0.5 text-sm">
              <span className=" text-rose-200">{enemy.character.name}順序</span>
            </div>
          )}

          <div className={phase === 'clash' ? 'flex items-stretch gap-1' : ''}>
            {phase === 'clash' && (
              <span className="flex w-5 shrink-0 items-center justify-center rounded border border-rose-400/50 bg-rose-950/85 text-[11px] text-rose-200">
                敵
              </span>
            )}
            <div
              className={`grid gap-1 rounded-md border border-slate-600/70 bg-slate-950/75 p-1 ${
                phase === 'clash' ? 'min-w-0 flex-1' : ''
              }`}
              style={{ gridTemplateColumns: `repeat(${requiredSlots}, minmax(0, 1fr))` }}
            >
              {phase === 'strategy'
                ? enemyIntel.slots.map((cmd, idx) =>
                    cmd ? (
                      <div
                        key={`e-intel-${idx}`}
                        className={`flex h-11 items-center justify-center rounded border ${COMMAND_COLOR_CLASSES[cmd]}`}
                      >
                        <CommandLabel commandType={cmd} />
                      </div>
                    ) : (
                      <div
                        key={`e-intel-${idx}`}
                        className="flex h-11 items-center justify-center rounded border border-dashed border-slate-500/80 bg-slate-950/70 font-mono text-sm text-slate-400"
                      >
                        ?
                      </div>
                    ),
                  )
                : (() => {
                    if (!enemy.plan) {
                      return null;
                    }
                    const cmdOutcomeB = new Map<number, boolean>();
                    const triggeredSkillByStartB = new Map<
                      number,
                      (typeof currentRoundEvents)[number]['fighters']['playerB']['skillEvaluations'][number]
                    >();
                    const interruptedSlotsB = new Set<number>();

                    for (const ev of currentRoundEvents) {
                      const isCurr = ev.slotIndex === latestRoundEvent?.slotIndex;
                      if (!isCurr || !isCommandReveal) {
                        cmdOutcomeB.set(ev.slotIndex, ev.fighters.playerB.commandSucceeded);
                      }
                      for (const sk of ev.fighters.playerB.skillEvaluations) {
                        const showSk =
                          !isCurr || (sk.triggered ? isShowingSkillStep : !isCommandReveal);
                        if (showSk) {
                          if (sk.triggered) {
                            triggeredSkillByStartB.set(sk.startSlot, sk);
                          } else {
                            for (let s = sk.startSlot; s <= sk.endSlot; s += 1) {
                              interruptedSlotsB.add(s);
                            }
                          }
                        }
                      }
                    }

                    const enemyNodes: ReactNode[] = [];
                    let eCursor = 0;
                    while (eCursor < enemy.plan.commands.length) {
                      const triggeredSk = triggeredSkillByStartB.get(eCursor);
                      if (triggeredSk) {
                        const span = triggeredSk.endSlot - triggeredSk.startSlot + 1;
                        const slice = enemy.plan.commands.slice(eCursor, eCursor + span);
                        enemyNodes.push(
                          <div
                            key={`e-sk-${triggeredSk.reservationId}-${triggeredSk.startSlot}`}
                            style={{ gridColumn: `span ${span}` }}
                            className="flex h-8 flex-col rounded border-2 border-amber-300 bg-purple-950/75 px-0.5 py-0.2 shadow-[0_0_10px_rgba(251,191,36,0.45)]"
                          >
                            <div className="truncate font-mono text-[10px] leading-none text-amber-200">
                              ✦{triggeredSk.skillName}
                            </div>
                            <div
                              className="mt-0.5 grid flex-1 gap-0.5"
                              style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
                            >
                              {slice.map((c) => {
                                const cmdSuccess = cmdOutcomeB.get(c.slotIndex);
                                const isJustFlipped =
                                  phase === 'clash' &&
                                  latestRoundEvent !== null &&
                                  c.slotIndex === latestRoundEvent.slotIndex;
                                return (
                                  <div
                                    key={`e-sk-cmd-${c.slotIndex}`}
                                    className={`flex items-center justify-center rounded border ${
                                      COMMAND_COLOR_CLASSES[c.commandType]
                                    } ${
                                      cmdSuccess === true
                                        ? 'brightness-115 ring-1 ring-white/80'
                                        : cmdSuccess === false
                                          ? 'opacity-35 grayscale-[40%]'
                                          : ''
                                    } ${isJustFlipped ? 'ring-2 ring-amber-300' : ''}`}
                                  >
                                    <span className="text-[11px] leading-none">
                                      {getCommandSingleCharText(c.commandType)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>,
                        );
                        eCursor += span;
                        continue;
                      }

                      const cmd = enemy.plan.commands[eCursor];
                      const isSlotPreRevealed = enemyIntel.slots[cmd.slotIndex] !== null;
                      const isRevealed =
                        isSlotPreRevealed ||
                        (latestRoundEvent !== null &&
                          (cmd.slotIndex < latestRoundEvent.slotIndex ||
                            (cmd.slotIndex === latestRoundEvent.slotIndex && !isCommandReveal)));
                      const isJustFlipped =
                        !isSlotPreRevealed &&
                        phase === 'clash' &&
                        latestRoundEvent !== null &&
                        cmd.slotIndex === latestRoundEvent.slotIndex &&
                        !isCommandReveal;

                      if (!isRevealed) {
                        enemyNodes.push(
                          <div
                            key={`e-hidden-${cmd.slotIndex}`}
                            className="flex h-8 items-center justify-center rounded border border-dashed border-slate-500/80 bg-slate-950/80 font-mono text-xs text-slate-400"
                          >
                            ?
                          </div>,
                        );
                        eCursor += 1;
                        continue;
                      }

                      const cmdSuccess = cmdOutcomeB.get(cmd.slotIndex);
                      const isInterrupted = interruptedSlotsB.has(cmd.slotIndex);

                      enemyNodes.push(
                        isJustFlipped ? (
                          <div
                            key={`e-revealed-${cmd.slotIndex}`}
                            className="animate-clash-flip card-flip-3d relative h-8 scale-105"
                          >
                            <div className="card-face-back absolute inset-0 flex items-center justify-center rounded border border-dashed border-slate-500/80 bg-slate-950/90 font-mono text-xs text-slate-400">
                              ?
                            </div>
                            <div
                              className={`card-face-front absolute inset-0 flex items-center justify-center gap-0.5 rounded border ring-2 ring-amber-300 ${
                                COMMAND_COLOR_CLASSES[cmd.commandType]
                              } ${
                                cmdSuccess === true
                                  ? 'brightness-115 shadow-[0_0_8px_rgba(255,255,255,0.35)]'
                                  : cmdSuccess === false
                                    ? 'opacity-35 grayscale-[40%]'
                                    : ''
                              }`}
                            >
                              <CommandLucideIcon
                                commandType={cmd.commandType}
                                className="h-3 w-3 shrink-0"
                              />
                              <span className="text-xs leading-none">
                                {getCommandSingleCharText(cmd.commandType)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div
                            key={`e-revealed-${cmd.slotIndex}`}
                            className={`flex h-8 items-center justify-center gap-0.5 rounded border transition-all duration-200 ${
                              COMMAND_COLOR_CLASSES[cmd.commandType]
                            } ${
                              cmdSuccess === true
                                ? 'brightness-115 ring-1 ring-white/80 shadow-[0_0_8px_rgba(255,255,255,0.35)]'
                                : cmdSuccess === false
                                  ? 'opacity-35 grayscale-[40%]'
                                  : ''
                            } ${
                              isInterrupted
                                ? 'ring-1 ring-red-500/80'
                                : cmd.isUsedBySkill
                                  ? 'ring-1 ring-cmd-skill'
                                  : ''
                            }`}
                          >
                            <CommandLucideIcon
                              commandType={cmd.commandType}
                              className="h-3 w-3 shrink-0"
                            />
                            <span className="text-xs leading-none">
                              {getCommandSingleCharText(cmd.commandType)}
                            </span>
                          </div>
                        ),
                      );
                      eCursor += 1;
                    }
                    return enemyNodes;
                  })()}
            </div>
          </div>

          {phase === 'strategy' && (
            <div className="my-1 flex h-6 items-center justify-between px-0.5 text-sm">
              <span className=" text-sky-200">{player.character.name}順序</span>
              <button
                type="button"
                aria-disabled={itemsA.length === 0}
                onClick={() => {
                  if (itemsA.length === 0) {
                    showToast('目前沒有已安排的指令可清空');
                    return;
                  }
                  onItemsAChange([]);
                }}
                className={`rounded border border-slate-500 bg-slate-900 px-2 py-0.2 text-sm text-slate-200 ${
                  itemsA.length === 0 ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
                }`}
              >
                清空
              </button>
            </div>
          )}

          <div className={phase === 'clash' ? 'flex items-stretch gap-1' : ''}>
            {phase === 'clash' && (
              <span className="flex w-5 shrink-0 items-center justify-center rounded border border-sky-400/50 bg-sky-950/85 text-[11px] text-sky-200">
                我
              </span>
            )}
            <div
              ref={trackRef}
              className={`grid gap-1 rounded-md border border-slate-500/80 bg-slate-950/80 p-1 ${
                phase === 'clash' ? 'min-w-0 flex-1' : ''
              }`}
              style={{ gridTemplateColumns: `repeat(${requiredSlots}, minmax(0, 1fr))` }}
            >
              {playerSlotNodes}
            </div>
          </div>
        </section>
      )}

      {/* 5. 底部操作／情報區塊（謀略顯示指令集、交鋒顯示戰鬥旁白與播放控制、結束顯示結算訊息） */}
      <section
        className={`flex h-40 shrink-0 flex-col gap-1.5 ${
          phase === 'strategy' ? 'dark-paper-panel' : `p-2 ${FF6_WINDOW_CLASS}`
        }`}
      >
        {phase === 'strategy' && (
          <>
            <div className="flex shrink-0 items-center justify-between gap-2 px-0.5 text-sm">
              <span className="text-slate-100">指令集</span>
              <div className="inline-flex rounded border border-slate-600 bg-slate-950 p-0.5 text-xs">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'commands', label: '指令' },
                    { id: 'skills', label: '招式' },
                  ] as const
                ).map((tab) => {
                  const active = paletteTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPaletteTab(tab.id)}
                      className={`cursor-pointer rounded-xs px-2 py-0.5 transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {submitError && (
              <div className="shrink-0 px-0.5 text-xs text-red-400">{submitError}</div>
            )}

            <div
              className={`relative min-h-0 flex-1 overflow-hidden ${
                dragState?.hasMoved && dragState.isRemoveZone
                  ? 'rounded-md border border-red-500 bg-red-950/40'
                  : ''
              }`}
            >
              {dragState?.hasMoved && dragState.isRemoveZone && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-red-950/85 text-sm text-red-200 backdrop-blur-[1px]">
                  放開即可移出指令順序
                </div>
              )}

              <div
                ref={paletteScrollRef}
                className="flex h-full flex-col gap-1.5 overflow-y-auto overscroll-contain py-0.5"
              >
                {(paletteTab === 'all' || paletteTab === 'commands') && (
                  <div className="grid grid-cols-5 gap-1">
                    {COMMAND_TYPES.map((cmd) => {
                      const count = Math.max(0, remainingPool[cmd]);
                      const epCost = config.ep.commandCost[cmd];
                      const hasEp = epCost <= availableEp;
                      const hasSlot = findFirstAvailableSlot(itemsA, 1, requiredSlots) !== null;
                      const canAdd = count > 0 && hasEp && hasSlot;
                      const disabledReason =
                        count <= 0
                          ? `「${getCommandText(cmd)}」指令不足`
                          : !hasEp
                            ? `EP 不足（需要 ${epCost}，剩餘 ${availableEp}）`
                            : !hasSlot
                              ? `指令欄位已滿（${requiredSlots} 格）`
                              : null;

                      return (
                        <button
                          key={`m-cmd-${cmd}`}
                          type="button"
                          aria-disabled={!canAdd}
                          onClick={() => {
                            if (suppressNextClickRef.current) {
                              suppressNextClickRef.current = false;
                              return;
                            }
                            if (disabledReason) {
                              showToast(disabledReason);
                            }
                          }}
                          onPointerDown={(e) => {
                            suppressNextClickRef.current = false;
                            if (!canAdd) return;
                            startPointerDrag(e, {
                              kind: 'palette-command',
                              commandType: cmd,
                              length: 1,
                              isSkill: false,
                              label: getCommandText(cmd),
                            });
                          }}
                          onPointerMove={movePointerDrag}
                          onPointerUp={endPointerDrag}
                          onPointerCancel={() => setDragState(null)}
                          className={`flex min-h-10 touch-none flex-col items-center justify-center rounded border bg-slate-900! px-0.5 py-1 text-xs transition-transform ${
                            canAdd
                              ? 'active:scale-95'
                              : 'cursor-not-allowed brightness-60 saturate-50'
                          } ${COMMAND_COLOR_CLASSES[cmd]} ${
                            count > 0 && !hasEp ? 'border-red-500!' : ''
                          }`}
                        >
                          <div className="flex items-center gap-0.5">
                            <CommandLucideIcon commandType={cmd} className="h-3.5 w-3.5 shrink-0" />
                            <CommandLabel commandType={cmd} className="text-xs" />
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] leading-none">
                            <span>×{count}</span>
                            {epCost > 0 && <span>-EP{epCost}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(paletteTab === 'all' || paletteTab === 'skills') &&
                  (config.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {config.skills.map((skill) => {
                        const formationCount = countPossibleSkillFormations(
                          skill.sequence,
                          remainingPool,
                        );
                        const epCost =
                          getSequenceEpCost(skill.sequence, config) + (skill.epCost ?? 0);
                        const hasMp = skill.mpCost <= availableMp;
                        const hasEp = epCost <= availableEp;
                        const hasSlot =
                          findFirstAvailableSlot(itemsA, skill.sequence.length, requiredSlots) !==
                          null;
                        const canAdd = formationCount > 0 && hasMp && hasEp && hasSlot;
                        const disabledReason =
                          formationCount <= 0
                            ? `組成「${skill.name}」的指令不足`
                            : !hasMp
                              ? `MP 不足（需要 ${skill.mpCost}，剩餘 ${availableMp}）`
                              : !hasEp
                                ? `EP 不足（需要 ${epCost}，剩餘 ${availableEp}）`
                                : !hasSlot
                                  ? `連續空位不足（需要 ${skill.sequence.length} 格）`
                                  : null;

                        return (
                          <button
                            key={`m-skill-${skill.id}`}
                            type="button"
                            aria-disabled={!canAdd}
                            onClick={() => {
                              if (suppressNextClickRef.current) {
                                suppressNextClickRef.current = false;
                                return;
                              }
                              if (disabledReason) {
                                showToast(disabledReason);
                              }
                            }}
                            onPointerDown={(e) => {
                              suppressNextClickRef.current = false;
                              if (!canAdd) return;
                              startPointerDrag(e, {
                                kind: 'palette-skill',
                                skill,
                                length: skill.sequence.length,
                                isSkill: true,
                                label: `✦${skill.name}`,
                              });
                            }}
                            onPointerMove={movePointerDrag}
                            onPointerUp={endPointerDrag}
                            onPointerCancel={() => setDragState(null)}
                            className={`flex min-h-10 touch-none items-center gap-1 rounded border bg-slate-900! px-1.5 py-1 text-xs transition-transform ${
                              canAdd
                                ? 'active:scale-95'
                                : 'cursor-not-allowed brightness-60 saturate-50'
                            } ${SKILL_COLOR_CLASS} ${
                              formationCount > 0 && (!hasMp || !hasEp) ? 'border-red-500!' : ''
                            }`}
                          >
                            <span className="text-cmd-skill">{skill.name}</span>
                            <span className="inline-flex items-center gap-0.5">
                              {skill.sequence.map((seqCmd, seqIdx) => (
                                <span
                                  key={`${skill.id}-${seqIdx}`}
                                  className={`rounded border px-0.5 text-[11px] leading-tight ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                                >
                                  {getCommandShortText(seqCmd)}
                                </span>
                              ))}
                            </span>
                            {skill.mpCost > 0 && (
                              <span className="font-mono text-[11px] text-sky-300">
                                -MP{skill.mpCost}
                              </span>
                            )}
                            {epCost > 0 && (
                              <span className="font-mono text-[11px] text-violet-300">
                                -EP{epCost}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    paletteTab === 'skills' && (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        目前沒有設定招式
                      </div>
                    )
                  ))}
              </div>
            </div>
          </>
        )}

        {phase === 'clash' && (
          <div className="flex h-full flex-col justify-between gap-1.5 rounded-md border border-slate-600/80 bg-slate-950/75 p-2">
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto text-xs leading-relaxed text-slate-100">
              {clashNarrationLines.map((line, idx) => (
                <p
                  key={`narration-${latestRoundEvent?.slotIndex ?? 'start'}-${idx}`}
                  className={idx > 0 ? ' text-amber-200' : ''}
                >
                  {line}
                </p>
              ))}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-700/70 pt-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsAutoPlaying((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-500 bg-slate-900 px-2 py-1 text-xs text-slate-100 hover:border-slate-300"
                >
                  {isAutoPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>暫停</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>自動</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPlaybackSpeed((prev) => (prev === 1 ? 2 : 1))}
                  className="cursor-pointer rounded border border-slate-500 bg-slate-900 px-2 py-1 font-mono text-xs text-amber-200 hover:border-slate-300"
                >
                  {playbackSpeed}×
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleNextStep}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border-2 px-3 py-1 text-sm text-white shadow active:scale-95 ${
                    isReadyToEndRound
                      ? 'border-amber-300 bg-amber-600'
                      : 'border-indigo-300 bg-indigo-600'
                  }`}
                >
                  <StepForward className="h-4 w-4" aria-hidden="true" />
                  <span>{isReadyToEndRound ? '結束回合' : '下一步'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'finished' && (
          <div className="flex h-full flex-col items-center justify-center gap-1 rounded-md border border-slate-600/80 bg-slate-950/75 p-2 text-center">
            <span className="text-sm text-amber-300">戰鬥結束</span>
            <span className="text-xs text-slate-300">
              {outcome.status === 'winner'
                ? `勝利者為 ${names[outcome.winner]}，點擊「再戰」可重新開始。`
                : '雙方同時 HP 歸零，點擊「再戰」可重新開始。'}
            </span>
          </div>
        )}
      </section>

      {/* 6. 最下方：我方狀態欄（左上角名字、右上角狀態標籤＋HP / RP / MP / EP 狀態條） */}
      <section className="wood-table-panel relative shrink-0">
        <Toast
          toast={toast}
          onClose={clearToast}
          className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2"
        />
        <div className="mb-1 flex items-center justify-between gap-2 border-b border-amber-200/20">
          <span className="truncate text-sm font-medium text-amber-100 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
            {player.character.name}
          </span>
          {(player.mindEyeActive || isPlayerWeakened) && (
            <div className="relative flex shrink-0 items-center gap-1">
              {player.mindEyeActive && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMindEyeTip((prev) => !prev)}
                    className="cursor-pointer rounded border border-purple-400/75 bg-purple-950/90 px-1.5 py-0.5 text-[11px] leading-none text-purple-200 shadow-sm hover:border-purple-300"
                  >
                    ✦ 心眼
                  </button>
                  {showMindEyeTip && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowMindEyeTip(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute right-0 bottom-full z-50 mb-1.5 w-52 rounded-lg border border-purple-400/75 bg-slate-950/95 p-2 text-xs leading-relaxed text-slate-100 shadow-xl backdrop-blur-xs">
                        <div className="mb-0.5 font-medium text-purple-200">✦ 心眼</div>
                        <p className="m-0 text-slate-200">處於心眼狀態，能看清敵方所有行動。</p>
                      </div>
                    </>
                  )}
                </>
              )}
              {isPlayerWeakened && (
                <span className="rounded border border-red-400/75 bg-red-950/90 px-1.5 py-0.5 text-[11px] leading-none text-red-200 shadow-sm">
                  虛弱
                </span>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
          <PixelMiniBar
            label="HP"
            current={displayedPlayerHp}
            max={player.character.stats.hp}
            barColor={getHpBarColor(displayedPlayerHp, player.character.stats.hp)}
          />
          <PixelMiniBar
            label="RP"
            current={displayedPlayerRp}
            max={player.character.stats.rp}
            barColor={displayedPlayerRp === 0 ? 'bg-red-500' : 'bg-amber-400'}
          />
          <PixelMiniBar
            label="MP"
            current={player.mp.current}
            max={player.character.stats.mp}
            reserved={phase === 'strategy' ? reservedMp : player.mp.reserved}
            barColor="bg-sky-500"
          />
          <PixelMiniBar
            label="EP"
            current={player.ep.current}
            max={player.character.stats.ep}
            reserved={phase === 'strategy' ? reservedEp : player.ep.reserved}
            barColor="bg-violet-500"
          />
        </div>
      </section>

      {/* 敵方情資氣泡（置於最外層避免受舞台內 z-10 stacking context 遮擋） */}
      {showEnemyIntel && phase === 'strategy' && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowEnemyIntel(false)}
            aria-hidden="true"
          />
          <div
            ref={intelPopoverRef}
            style={{ top: 0, left: 0, visibility: 'hidden' }}
            className="fixed z-50 overflow-y-auto rounded-lg border-2 border-purple-400/70 bg-slate-950/95 p-2.5 text-sm text-slate-100 shadow-xl backdrop-blur-xs"
          >
            <div className="mb-2 border-b border-slate-600/70 pb-1">
              <span className=" text-rose-200">{enemy.character.name}情報</span>
            </div>

            <div className="mb-2.5 grid grid-cols-2 gap-x-3 gap-y-1 rounded border border-slate-700/80 bg-slate-900/70 px-2 py-1.5 font-mono text-sm">
              <div className="flex items-center justify-between gap-1">
                <span className=" text-emerald-300">HP</span>
                <span className={enemyIntel.revealedStats.hp ? 'text-slate-100' : 'text-slate-400'}>
                  {enemyIntel.revealedStats.hp
                    ? `${enemy.hp} / ${enemy.character.stats.hp}`
                    : '??? / ???'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className=" text-amber-300">RP</span>
                <span className={enemyIntel.revealedStats.rp ? 'text-slate-100' : 'text-slate-400'}>
                  {enemyIntel.revealedStats.rp
                    ? `${enemy.rp} / ${enemy.character.stats.rp}`
                    : '??? / ???'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className=" text-sky-300">MP</span>
                <span className={enemyIntel.revealedStats.mp ? 'text-slate-100' : 'text-slate-400'}>
                  {enemyIntel.revealedStats.mp
                    ? `${enemy.mp.current} / ${enemy.character.stats.mp}`
                    : '??? / ???'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className=" text-violet-300">EP</span>
                <span className={enemyIntel.revealedStats.ep ? 'text-slate-100' : 'text-slate-400'}>
                  {enemyIntel.revealedStats.ep
                    ? `${enemy.ep.current} / ${enemy.character.stats.ep}`
                    : '??? / ???'}
                </span>
              </div>
            </div>

            <div className="mb-1 text-slate-300">擁有的指令：</div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {enemyIntel.poolEntries.map((entry, idx) =>
                entry.kind === 'hidden' ? (
                  <span
                    key={`pop-pool-${idx}`}
                    className="rounded border border-slate-600 bg-slate-900/90 px-2 py-0.5 font-mono text-sm text-slate-400"
                  >
                    ? × ?
                  </span>
                ) : (
                  <span
                    key={`pop-pool-${entry.commandType}`}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm ${COMMAND_COLOR_CLASSES[entry.commandType]}`}
                  >
                    <CommandLabel commandType={entry.commandType} className="text-sm" />
                    <span className="font-mono">× {entry.kind === 'full' ? entry.count : '?'}</span>
                  </span>
                ),
              )}
            </div>

            <div className="mb-1 text-slate-300">擁有招式：</div>
            <div className="flex flex-wrap gap-1.5">
              {enemyIntel.skills.map((entry, idx) =>
                entry.revealed ? (
                  <span
                    key={`pop-skill-${entry.skill.id}`}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm ${SKILL_COLOR_CLASS}`}
                  >
                    <span className="text-cmd-skill">✦{entry.skill.name}</span>
                    <span className="inline-flex items-center gap-0.5">
                      {entry.skill.sequence.map((seqCmd, seqIdx) => (
                        <span
                          key={`${entry.skill.id}-pop-${seqIdx}`}
                          className={`rounded border px-1 text-xs ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                        >
                          {getCommandShortText(seqCmd)}
                        </span>
                      ))}
                    </span>
                  </span>
                ) : (
                  <span
                    key={`pop-skill-${idx}`}
                    className="rounded border border-slate-600 bg-slate-900/90 px-2 py-0.5 font-mono text-sm text-slate-400"
                  >
                    ???（???）
                  </span>
                ),
              )}
            </div>
          </div>
        </>
      )}

      {/* 拖曳中的跟隨浮動預覽 */}
      {dragState?.hasMoved && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-slate-100 bg-slate-900/95 px-2.5 py-1 font-mono text-sm text-white shadow-lg"
          style={{ left: dragState.currentX, top: dragState.currentY - 20 }}
        >
          {dragState.origin.label}
        </div>
      )}

      {/* 彈窗：戰鬥紀錄 / 數值與規則設定 */}
      {modalMode !== 'none' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-2 sm:items-center"
          onClick={() => setModalMode('none')}
        >
          <div
            className="max-h-[85dvh] w-full max-w-[440px] overflow-y-auto rounded-xl border-2 border-slate-300 bg-bg p-3 text-fg-heading shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
              <strong className="text-base">
                {modalMode === 'log' ? '完整戰鬥紀錄' : '角色與規則設定'}
              </strong>
              <button
                type="button"
                onClick={() => setModalMode('none')}
                className="cursor-pointer rounded border border-border px-2.5 py-0.5 text-sm"
              >
                關閉
              </button>
            </div>
            {modalMode === 'log' ? (
              <BattleEventLog events={events} names={names} />
            ) : (
              <div className="flex flex-col gap-2">
                <CharacterStatsEditor
                  side="playerA"
                  label="我方"
                  character={player.character}
                  disabled={!(phase === 'strategy' && roundNumber === 1)}
                  onChange={onCharacterChange}
                />
                <CharacterStatsEditor
                  side="playerB"
                  label="敵方"
                  character={enemy.character}
                  disabled={!(phase === 'strategy' && roundNumber === 1)}
                  onChange={onCharacterChange}
                />
                <BattleConfigEditor
                  config={config}
                  disabled={phase !== 'strategy'}
                  onChange={onConfigChange}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
