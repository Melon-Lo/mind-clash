import { Droplets, Eye, Flame, Hammer, Mountain, Shield } from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { getRemainingCommandPool } from '../../application/battle-planner.ts';
import type { EnemyIntelView } from '../../application/enemy-intel.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattlePlan } from '../../domain/types/battle-plan.ts';
import type { BattleState } from '../../domain/types/battle-state.ts';
import type { Character, PlayerSide } from '../../domain/types/character.ts';
import { COMMAND_TYPES, type CommandType } from '../../domain/types/command.ts';
import type { Skill } from '../../domain/types/skill.ts';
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
import { COMMAND_COLOR_CLASSES, SKILL_COLOR_CLASS } from '../utils/ui-styles.ts';
import { BattleConfigEditor } from './BattleConfigEditor.tsx';
import { BattleEventLog } from './BattleEventLog.tsx';
import { CharacterStatsEditor } from './CharacterStatsEditor.tsx';
import { ArenaPixelBackdrop, EnemyPixelSprite, HeroPixelSprite } from './PixelArtSprites.tsx';

interface MobileBattleViewProps {
  readonly battleState: BattleState;
  readonly itemsA: readonly SequenceItem[];
  readonly previewPlanA: BattlePlan;
  readonly enemyIntel: EnemyIntelView;
  readonly submitError: string | null;
  readonly onItemsAChange: (nextItems: readonly SequenceItem[]) => void;
  readonly onStartClash: () => void;
  readonly onStepClash: () => void;
  readonly onRunRoundEnd: () => void;
  readonly onReset: () => void;
  readonly onCharacterChange: (side: PlayerSide, nextChar: Character) => void;
  readonly onConfigChange: (nextConfig: BattleConfig) => void;
  readonly onSwitchToDevView: () => void;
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

function CommandLucideIcon({
  commandType,
  className = 'h-4 w-4',
}: {
  readonly commandType: CommandType;
  readonly className?: string;
}) {
  if (commandType === 'AW') {
    return <Droplets className={className} aria-hidden="true" />;
  }
  if (commandType === 'AF') {
    return <Flame className={className} aria-hidden="true" />;
  }
  if (commandType === 'AE') {
    return <Mountain className={className} aria-hidden="true" />;
  }
  if (commandType === 'D') {
    return <Shield className={className} aria-hidden="true" />;
  }
  return <Hammer className={className} aria-hidden="true" />;
}

function PixelMiniBar({
  label,
  current,
  max,
  reserved = 0,
  barColor,
}: {
  readonly label: string;
  readonly current: number;
  readonly max: number;
  readonly reserved?: number;
  readonly barColor: string;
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
      <span className="w-7 shrink-0 font-mono font-bold text-slate-200">{label}</span>
      <div
        className={`flex h-3 flex-1 overflow-hidden rounded-xs border bg-slate-950 ${
          isOverflow ? 'border-red-500' : 'border-slate-500/80'
        }`}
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
      </div>
      <span
        className={`shrink-0 font-mono text-sm ${isOverflow ? 'text-red-400' : 'text-slate-200'}`}
      >
        {clampedReserved > 0
          ? `${available}(-${label}${clampedReserved})`
          : `${current}/${safeMax}`}
      </span>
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

export function MobileBattleView({
  battleState,
  itemsA,
  previewPlanA,
  enemyIntel,
  submitError,
  onItemsAChange,
  onStartClash,
  onStepClash,
  onRunRoundEnd,
  onReset,
  onCharacterChange,
  onConfigChange,
  onSwitchToDevView,
}: MobileBattleViewProps) {
  const [modalMode, setModalMode] = useState<'none' | 'log' | 'config'>('none');
  const [showEnemyIntel, setShowEnemyIntel] = useState(false);
  const [dragState, setDragState] = useState<PointerDragState | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const eyeBtnRef = useRef<HTMLButtonElement | null>(null);
  const intelPopoverRef = useRef<HTMLDivElement | null>(null);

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
      const anchor = btn.getBoundingClientRect();

      // 先決定寬度並重設高度限制，再量測實際內容高度
      const width = Math.min(PREFERRED_WIDTH, viewportW - VIEWPORT_MARGIN * 2);
      pop.style.width = `${width}px`;
      pop.style.maxHeight = 'none';
      const contentHeight = pop.scrollHeight;

      const spaceAbove = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
      const spaceBelow = viewportH - anchor.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;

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
      top = Math.max(VIEWPORT_MARGIN, top);

      // 水平方向以按鈕右緣對齊，並夾在螢幕左右邊界之內
      const preferredLeft = anchor.right - width;
      const left = Math.min(
        Math.max(VIEWPORT_MARGIN, preferredLeft),
        viewportW - width - VIEWPORT_MARGIN,
      );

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

  const { config, fighters, phase, roundNumber, currentSlotIndex, events, outcome } = battleState;
  const player = fighters.playerA;
  const enemy = fighters.playerB;
  const requiredSlots = config.requiredCommandSlots;
  const insight = Math.min(10, Math.max(0, Math.round(player.character.stats.insight ?? 0)));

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
    const epCost = getSequenceEpCost(skill.sequence, config);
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
                  label: item.commandType,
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
                className="absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-red-400 bg-slate-950 text-sm leading-none font-bold text-red-400"
                title="移除"
              >
                ×
              </button>
              <CommandLucideIcon commandType={item.commandType} className="h-4 w-4" />
              <span className="font-mono text-sm leading-none font-bold">{item.commandType}</span>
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
                className="absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-red-400 bg-slate-950 text-sm leading-none font-bold text-red-400"
                title="移除招式"
              >
                ×
              </button>
              <div className="truncate pr-4 pl-0.5 font-mono text-sm leading-none font-bold text-cmd-skill">
                ✦{skill?.name ?? item.skillId}
              </div>
              <div className="mt-0.5 grid flex-1 grid-cols-2 gap-0.5">
                {item.sequence.map((seqCmd, seqIdx) => (
                  <div
                    key={`${item.uid}-${seqIdx}`}
                    className={`flex items-center justify-center rounded border ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                  >
                    <span className="font-mono text-sm leading-none font-bold">{seqCmd}</span>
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
    for (const cmd of player.plan.commands) {
      const isActive = phase === 'clash' && cmd.slotIndex === currentSlotIndex;
      playerSlotNodes.push(
        <div
          key={`p-locked-${cmd.slotIndex}`}
          className={`flex h-12 flex-col items-center justify-center rounded-md border-2 ${
            COMMAND_COLOR_CLASSES[cmd.commandType]
          } ${cmd.isUsedBySkill ? 'ring-1 ring-cmd-skill' : ''} ${
            isActive ? 'scale-105 ring-2 ring-amber-300' : ''
          }`}
        >
          <CommandLucideIcon commandType={cmd.commandType} className="h-4 w-4" />
          <span className="font-mono text-sm leading-none font-bold">{cmd.commandType}</span>
        </div>,
      );
    }
  }

  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const latestSkillTriggered = latestEvent
    ? [
        ...latestEvent.fighters.playerA.skillEvaluations
          .filter((s) => s.triggered)
          .map((s) => `${player.character.name} 發動【${s.skillName}】`),
        ...latestEvent.fighters.playerB.skillEvaluations
          .filter((s) => s.triggered)
          .map((s) => `${enemy.character.name} 發動【${s.skillName}】`),
      ]
    : [];

  const names: Readonly<Record<PlayerSide, string>> = {
    playerA: player.character.name,
    playerB: enemy.character.name,
  };

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[440px] flex-col gap-1.5 overflow-hidden bg-[#070b1a] p-2 text-sm text-slate-100 select-none">
      {/* 1. 頂部 HUD */}
      <header className="flex shrink-0 items-center justify-between gap-1 px-0.5">
        <div className="flex items-center gap-1">
          <span className="rounded border border-slate-400/70 bg-[#172554] px-2 py-0.5 font-mono text-sm font-bold">
            R{roundNumber}
          </span>
          <span className="rounded border border-purple-400/60 bg-purple-950/70 px-2 py-0.5 text-sm font-semibold text-purple-200">
            {phase === 'strategy' ? '謀略' : phase === 'clash' ? '交鋒' : '結束'}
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
          <button
            type="button"
            onClick={onSwitchToDevView}
            className="cursor-pointer rounded border border-sky-400/60 bg-sky-950/70 px-2 py-0.5 text-sm font-medium text-sky-200 hover:border-sky-300"
          >
            測試
          </button>
        </div>
      </header>

      {/* 2. 頂部：敵方血條 */}
      <section className={`shrink-0 px-2 py-1.5 ${FF6_WINDOW_CLASS}`}>
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
          <PixelMiniBar
            label="HP"
            current={enemy.hp}
            max={enemy.character.stats.hp}
            barColor="bg-emerald-500"
          />
          <PixelMiniBar
            label="RP"
            current={enemy.rp}
            max={enemy.character.stats.rp}
            barColor={enemy.rp === 0 ? 'bg-red-500' : 'bg-amber-400'}
          />
          <PixelMiniBar
            label="MP"
            current={enemy.mp.current}
            max={enemy.character.stats.mp}
            reserved={phase === 'strategy' ? 0 : enemy.mp.reserved}
            barColor="bg-sky-500"
          />
          <PixelMiniBar
            label="EP"
            current={enemy.ep.current}
            max={enemy.character.stats.ep}
            reserved={phase === 'strategy' ? 0 : enemy.ep.reserved}
            barColor="bg-violet-500"
          />
        </div>
      </section>

      {/* 3. 中央舞台：人物在兩側稍往下、敵人頭上放眼睛提示、中間放「交鋒！」 */}
      <section className="relative flex min-h-0 flex-1 flex-col justify-end rounded-lg border-2 border-slate-400/70 bg-slate-950 p-2">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-md">
          <ArenaPixelBackdrop />
        </div>

        {(latestSkillTriggered.length > 0 || phase === 'finished') && (
          <div className="relative z-10 mb-auto flex justify-center">
            {latestSkillTriggered.length > 0 && phase !== 'finished' && (
              <div className="rounded-full border border-cmd-skill bg-slate-950/90 px-3 py-0.5 text-sm font-bold text-slate-100 shadow-md">
                ✦ {latestSkillTriggered.join(' · ')}
              </div>
            )}
            {phase === 'finished' && (
              <div className="rounded-full border border-amber-400 bg-slate-950/90 px-3 py-0.5 text-sm font-bold text-amber-300">
                {outcome.status === 'winner'
                  ? `勝利者：${names[outcome.winner]}`
                  : '勝負未定（雙方同時 HP 歸零）'}
              </div>
            )}
          </div>
        )}

        <div className="relative z-10 mb-1 flex items-end justify-between gap-2 px-1">
          {/* 左側：我方角色 */}
          <div className="flex flex-col items-center">
            {latestEvent && latestEvent.fighters.playerA.hpDelta < 0 && (
              <span className="mb-0.5 rounded bg-red-950/90 px-1.5 font-mono text-sm font-bold text-red-300">
                {latestEvent.fighters.playerA.hpDelta} HP
              </span>
            )}
            <HeroPixelSprite className="h-16 w-16 drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)]" />
          </div>

          {/* 雙方正中間：交鋒按鈕 */}
          <div className="mb-1 flex flex-col items-center gap-1">
            {latestEvent && (
              <div className="flex items-center gap-1.5 rounded-md border border-slate-400/60 bg-slate-950/85 px-2 py-0.5">
                <CommandLucideIcon
                  commandType={latestEvent.fighters.playerA.commandType}
                  className="h-4 w-4"
                />
                <span className="font-mono text-sm font-bold text-amber-300">VS</span>
                <CommandLucideIcon
                  commandType={latestEvent.fighters.playerB.commandType}
                  className="h-4 w-4"
                />
              </div>
            )}

            {phase === 'strategy' && (
              <button
                type="button"
                disabled={!previewPlanA.isValid}
                onClick={onStartClash}
                className="min-w-[96px] cursor-pointer rounded-lg border-2 border-slate-100 bg-gradient-to-b from-purple-600 to-indigo-800 px-4 py-1.5 text-base font-bold tracking-wider text-white shadow-[0_0_12px_rgba(168,85,247,0.5)] transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                交鋒！
              </button>
            )}
            {phase === 'clash' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onStepClash}
                  className="cursor-pointer rounded-md border-2 border-slate-100 bg-indigo-700 px-3 py-1 text-sm font-bold text-white active:scale-95"
                >
                  下一招
                </button>
                <button
                  type="button"
                  onClick={onRunRoundEnd}
                  className="cursor-pointer rounded-md border border-slate-400 bg-slate-800 px-2.5 py-1 text-sm font-semibold text-slate-200 active:scale-95"
                >
                  全結算
                </button>
              </div>
            )}
            {phase === 'finished' && (
              <button
                type="button"
                onClick={onReset}
                className="min-w-[96px] cursor-pointer rounded-lg border-2 border-amber-300 bg-amber-700 px-4 py-1.5 text-base font-bold text-white active:scale-95"
              >
                再戰
              </button>
            )}
          </div>

          {/* 右側：敵人頭上眼睛提示＋點擊後於原位彈出半透明詳細情資 */}
          <div className="relative flex flex-col items-center">
            <button
              ref={eyeBtnRef}
              type="button"
              onClick={() => setShowEnemyIntel((prev) => !prev)}
              className="mb-1 inline-flex cursor-pointer items-center gap-1 rounded-full border border-purple-400/80 bg-purple-950/90 px-2 py-0.5 text-sm font-semibold text-purple-100 shadow-md transition-transform hover:scale-105 active:scale-95"
              title="點擊查看敵方詳細指令與招式情報"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>{insight * 10}%</span>
            </button>

            {showEnemyIntel && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowEnemyIntel(false)}
                  aria-hidden="true"
                />
                <div
                  ref={intelPopoverRef}
                  style={{ top: 0, left: 0, visibility: 'hidden' }}
                  className="fixed z-40 overflow-y-auto rounded-lg border-2 border-purple-400/70 bg-slate-950/85 p-2.5 text-sm text-slate-100 shadow-xl backdrop-blur-xs"
                >
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-600/70 pb-1">
                    <span className="font-bold text-rose-200">{enemy.character.name}情報</span>
                    <span className="font-mono text-sm text-purple-300">
                      猜招 {insight}（{insight * 10}%）
                    </span>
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
                          className={`rounded border px-2 py-0.5 font-mono text-sm font-semibold ${COMMAND_COLOR_CLASSES[entry.commandType]}`}
                        >
                          {entry.commandType} × {entry.kind === 'full' ? entry.count : '?'}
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
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm font-semibold ${SKILL_COLOR_CLASS}`}
                        >
                          <span className="text-cmd-skill">✦{entry.skill.name}</span>
                          <span className="inline-flex items-center gap-0.5">
                            {entry.skill.sequence.map((seqCmd, seqIdx) => (
                              <span
                                key={`${entry.skill.id}-pop-${seqIdx}`}
                                className={`rounded border px-1 font-mono text-sm font-bold ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                              >
                                {seqCmd}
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

            {latestEvent && latestEvent.fighters.playerB.hpDelta < 0 && (
              <span className="mb-0.5 rounded bg-red-950/90 px-1.5 font-mono text-sm font-bold text-red-300">
                {latestEvent.fighters.playerB.hpDelta} HP
              </span>
            )}
            <EnemyPixelSprite className="h-16 w-16 drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)]" />
          </div>
        </div>
      </section>

      {/* 4. 中下方：雙方指令順序上下疊加 */}
      <section className={`shrink-0 p-2 ${FF6_WINDOW_CLASS}`}>
        <div className="mb-1 flex items-center justify-between px-0.5 text-sm">
          <span className="font-bold text-rose-200">{enemy.character.name}順序</span>
        </div>

        <div
          className="grid gap-1 rounded-md border border-slate-600/70 bg-slate-950/75 p-1"
          style={{ gridTemplateColumns: `repeat(${requiredSlots}, minmax(0, 1fr))` }}
        >
          {phase === 'strategy'
            ? enemyIntel.slots.map((cmd, idx) =>
                cmd ? (
                  <div
                    key={`e-intel-${idx}`}
                    className={`flex h-9 items-center justify-center rounded border ${COMMAND_COLOR_CLASSES[cmd]}`}
                  >
                    <span className="font-mono text-sm leading-none font-bold">{cmd}</span>
                  </div>
                ) : (
                  <div
                    key={`e-intel-${idx}`}
                    className="flex h-9 items-center justify-center rounded border border-dashed border-slate-500/80 bg-slate-950/70 font-mono text-sm font-bold text-slate-400"
                  >
                    ?
                  </div>
                ),
              )
            : enemy.plan?.commands.map((cmd) => {
                const isActive = phase === 'clash' && cmd.slotIndex === currentSlotIndex;
                return (
                  <div
                    key={`e-locked-${cmd.slotIndex}`}
                    className={`flex h-9 items-center justify-center rounded border ${
                      COMMAND_COLOR_CLASSES[cmd.commandType]
                    } ${cmd.isUsedBySkill ? 'ring-1 ring-cmd-skill' : ''} ${
                      isActive ? 'scale-105 ring-2 ring-amber-300' : ''
                    }`}
                  >
                    <span className="font-mono text-sm leading-none font-bold">
                      {cmd.commandType}
                    </span>
                  </div>
                );
              })}
        </div>

        <div className="my-1 flex items-center justify-between px-0.5 text-sm">
          <span className="font-bold text-sky-200">{player.character.name}順序</span>
          {phase === 'strategy' && (
            <button
              type="button"
              onClick={() => onItemsAChange([])}
              disabled={itemsA.length === 0}
              className="cursor-pointer rounded border border-slate-500 bg-slate-900 px-2 py-0.2 text-sm text-slate-200 disabled:opacity-40"
            >
              清空
            </button>
          )}
        </div>

        <div
          ref={trackRef}
          className="grid gap-1 rounded-md border border-slate-500/80 bg-slate-950/80 p-1"
          style={{ gridTemplateColumns: `repeat(${requiredSlots}, minmax(0, 1fr))` }}
        >
          {playerSlotNodes}
        </div>
      </section>

      {/* 5. 底部：上方為指令集，最下方為我方 HP / RP / MP / EP 數值條 */}
      <section className={`flex shrink-0 flex-col gap-1.5 p-2 ${FF6_WINDOW_CLASS}`}>
        {submitError && <div className="text-sm text-red-400">{submitError}</div>}

        <div
          className={`flex flex-col gap-1.5 rounded-md border p-1.5 ${
            dragState?.hasMoved && dragState.isRemoveZone
              ? 'border-red-500 bg-red-950/40'
              : 'border-slate-600/70 bg-slate-950/60'
          }`}
        >
          {dragState?.hasMoved && dragState.isRemoveZone && (
            <div className="text-center text-sm font-bold text-red-300">放開即可移出指令順序</div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {COMMAND_TYPES.flatMap((cmd) => {
              const count = Math.max(0, remainingPool[cmd]);
              const epCost = config.ep.commandCost[cmd];
              const hasEp = epCost <= availableEp;
              const hasSlot = findFirstAvailableSlot(itemsA, 1, requiredSlots) !== null;
              const canAdd = phase === 'strategy' && hasEp && hasSlot;

              return Array.from({ length: count }, (_, copyIdx) => (
                <button
                  key={`m-cmd-${cmd}-${copyIdx}`}
                  type="button"
                  disabled={!canAdd}
                  onPointerDown={(e) => {
                    if (!canAdd) return;
                    startPointerDrag(e, {
                      kind: 'palette-command',
                      commandType: cmd,
                      length: 1,
                      isSkill: false,
                      label: cmd,
                    });
                  }}
                  onPointerMove={movePointerDrag}
                  onPointerUp={endPointerDrag}
                  onPointerCancel={() => setDragState(null)}
                  className={`flex touch-none items-center gap-1 rounded border px-2 py-1 text-sm font-bold transition-transform active:scale-95 disabled:opacity-40 ${
                    COMMAND_COLOR_CLASSES[cmd]
                  } ${!hasEp ? 'border-red-500!' : ''}`}
                >
                  <CommandLucideIcon commandType={cmd} className="h-4 w-4" />
                  <span className="font-mono">{cmd}</span>
                  {epCost > 0 && <span className="font-mono text-sm opacity-90">-EP{epCost}</span>}
                </button>
              ));
            })}
          </div>

          {config.skills.some(
            (skill) => countPossibleSkillFormations(skill.sequence, remainingPool) > 0,
          ) && (
            <div className="flex flex-wrap gap-1.5">
              {config.skills.flatMap((skill) => {
                const formationCount = countPossibleSkillFormations(skill.sequence, remainingPool);
                if (formationCount <= 0) {
                  return [];
                }
                const epCost = getSequenceEpCost(skill.sequence, config);
                const hasMp = skill.mpCost <= availableMp;
                const hasEp = epCost <= availableEp;
                const hasSlot =
                  findFirstAvailableSlot(itemsA, skill.sequence.length, requiredSlots) !== null;
                const canAdd = phase === 'strategy' && hasMp && hasEp && hasSlot;

                return Array.from({ length: formationCount }, (_, copyIdx) => (
                  <button
                    key={`m-skill-${skill.id}-${copyIdx}`}
                    type="button"
                    disabled={!canAdd}
                    onPointerDown={(e) => {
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
                    className={`flex touch-none items-center gap-1.5 rounded border px-2 py-1 text-sm font-bold transition-transform active:scale-95 disabled:opacity-40 ${SKILL_COLOR_CLASS} ${
                      !hasMp || !hasEp ? 'border-red-500!' : ''
                    }`}
                  >
                    <span className="text-cmd-skill">✦{skill.name}</span>
                    <span className="inline-flex items-center gap-1">
                      {skill.sequence.map((seqCmd, seqIdx) => (
                        <span
                          key={`${skill.id}-${copyIdx}-${seqIdx}`}
                          className={`rounded border px-1 font-mono text-sm font-bold ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                        >
                          {seqCmd}
                        </span>
                      ))}
                    </span>
                    {skill.mpCost > 0 && (
                      <span className="font-mono text-sm text-sky-300">-MP{skill.mpCost}</span>
                    )}
                    {epCost > 0 && (
                      <span className="font-mono text-sm text-violet-300">-EP{epCost}</span>
                    )}
                  </button>
                ));
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 pt-0.5">
          <PixelMiniBar
            label="HP"
            current={player.hp}
            max={player.character.stats.hp}
            barColor="bg-emerald-500"
          />
          <PixelMiniBar
            label="RP"
            current={player.rp}
            max={player.character.stats.rp}
            barColor={player.rp === 0 ? 'bg-red-500' : 'bg-amber-400'}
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

      {/* 拖曳中的跟隨浮動預覽 */}
      {dragState?.hasMoved && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-slate-100 bg-slate-900/95 px-2.5 py-1 font-mono text-sm font-bold text-white shadow-lg"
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
