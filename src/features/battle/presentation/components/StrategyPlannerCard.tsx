import { type DragEvent, type ReactNode, useState } from 'react';

import {
  createDefaultCommandSequence,
  getRemainingCommandPool,
} from '../../application/battle-planner.ts';
import type { BattleConfig } from '../../domain/types/battle-config.ts';
import type { BattlePlan } from '../../domain/types/battle-plan.ts';
import type { FighterBattleState } from '../../domain/types/battle-state.ts';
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
  getUsedSlotCount,
  type SequenceItem,
} from '../utils/sequence-items.ts';
import {
  BADGE_SUCCESS_CLASS,
  BADGE_WARN_CLASS,
  BTN_SM_CLASS,
  COMMAND_COLOR_CLASSES,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
  SKILL_COLOR_CLASS,
} from '../utils/ui-styles.ts';

type DragPayload =
  | {
      readonly source: 'sequence';
      readonly uid: string;
      readonly length: number;
    }
  | {
      readonly source: 'palette-command';
      readonly commandType: CommandType;
      readonly length: 1;
    }
  | {
      readonly source: 'palette-skill';
      readonly skillId: string;
      readonly length: number;
    };

interface DropPreview {
  readonly startSlot: number;
  readonly length: number;
  readonly isValid: boolean;
  readonly isSkill: boolean;
}

interface StrategyPlannerCardProps {
  readonly label: string;
  readonly fighter: FighterBattleState;
  readonly items: readonly SequenceItem[];
  readonly livePlan: BattlePlan;
  readonly config: BattleConfig;
  readonly disabled: boolean;
  readonly onItemsChange: (nextItems: readonly SequenceItem[]) => void;
}

const SLOT_WIDTH_PX = 84;
const SLOT_GAP_PX = 8;

const REMOVE_CIRCLE_BTN_CLASS =
  'absolute top-1 right-1 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-red-500/60 bg-bg/95 text-[11px] leading-none font-bold text-red-600 shadow-xs transition-colors hover:bg-red-500 hover:text-white dark:text-red-400 dark:hover:bg-red-500 dark:hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

export function StrategyPlannerCard({
  label,
  fighter,
  items,
  livePlan,
  config,
  disabled,
  onItemsChange,
}: StrategyPlannerCardProps) {
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [isOverRemoveZone, setIsOverRemoveZone] = useState(false);

  const totalSlots = config.requiredCommandSlots;
  const placedCommands = getPlacedCommandsList(items);
  const usedSlots = getUsedSlotCount(items);
  const remainingPool = getRemainingCommandPool(placedCommands, config);

  const findSkill = (skillId: string): Skill | undefined =>
    config.skills.find((s) => s.id === skillId);

  const { reservedMp, reservedEp } = getPlannedResourceUsage(items, config);
  const availableMp = fighter.mp.current - reservedMp;
  const availableEp = fighter.ep.current - reservedEp;

  const clearDragState = () => {
    setDragPayload(null);
    setDropPreview(null);
    setIsOverRemoveZone(false);
  };

  const buildPaletteSequenceItem = (
    payload: Extract<DragPayload, { source: 'palette-command' | 'palette-skill' }>,
    startSlot: number,
  ): SequenceItem | null => {
    if (payload.source === 'palette-command') {
      const epCost = config.ep.commandCost[payload.commandType];
      if (
        !canFitSequenceInPool([payload.commandType], remainingPool) ||
        !canPlaceAtSlot(items, startSlot, 1, totalSlots) ||
        epCost > availableEp
      ) {
        return null;
      }
      return {
        uid: createSequenceUid(),
        startSlot,
        kind: 'command',
        commandType: payload.commandType,
      };
    }
    const skill = findSkill(payload.skillId);
    if (!skill) {
      return null;
    }
    const epCost = getSequenceEpCost(skill.sequence, config);
    if (
      !canFitSequenceInPool(skill.sequence, remainingPool) ||
      !canPlaceAtSlot(items, startSlot, skill.sequence.length, totalSlots) ||
      skill.mpCost > availableMp ||
      epCost > availableEp
    ) {
      return null;
    }
    return {
      uid: createSequenceUid(),
      startSlot,
      kind: 'skill',
      skillId: skill.id,
      sequence: skill.sequence,
    };
  };

  const addCommand = (cmd: CommandType) => {
    if (disabled) {
      return;
    }
    const targetSlot = findFirstAvailableSlot(items, 1, totalSlots);
    if (targetSlot === null) {
      return;
    }
    const nextItem = buildPaletteSequenceItem(
      { source: 'palette-command', commandType: cmd, length: 1 },
      targetSlot,
    );
    if (nextItem) {
      onItemsChange([...items, nextItem]);
    }
  };

  const addSkill = (skill: Skill) => {
    if (disabled) {
      return;
    }
    const targetSlot = findFirstAvailableSlot(items, skill.sequence.length, totalSlots);
    if (targetSlot === null) {
      return;
    }
    const nextItem = buildPaletteSequenceItem(
      { source: 'palette-skill', skillId: skill.id, length: skill.sequence.length },
      targetSlot,
    );
    if (nextItem) {
      onItemsChange([...items, nextItem]);
    }
  };

  const removeItemByUid = (uid: string) => {
    if (disabled) {
      return;
    }
    onItemsChange(items.filter((item) => item.uid !== uid));
  };

  const moveSequenceItemToSlot = (uid: string, targetStartSlot: number) => {
    const target = items.find((item) => item.uid === uid);
    if (!target) {
      return;
    }
    const length = getItemSlotCount(target);
    if (!canPlaceAtSlot(items, targetStartSlot, length, totalSlots, uid)) {
      return;
    }
    onItemsChange(
      items.map((item) => (item.uid === uid ? { ...item, startSlot: targetStartSlot } : item)),
    );
  };

  const handleDragStart = (e: DragEvent<HTMLElement>, payload: DragPayload) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = payload.source === 'sequence' ? 'move' : 'copy';
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
    setDragPayload(payload);
  };

  const computeDropPreview = (rawHoveredSlot: number, payload: DragPayload): DropPreview => {
    const length = Math.min(payload.length, totalSlots);
    const clampedStart = Math.max(0, Math.min(rawHoveredSlot, totalSlots - length));
    const excludeUid = payload.source === 'sequence' ? payload.uid : undefined;
    const isValid = canPlaceAtSlot(items, clampedStart, length, totalSlots, excludeUid);
    const isSkill =
      payload.source === 'palette-skill' ||
      (payload.source === 'sequence' &&
        items.find((item) => item.uid === payload.uid)?.kind === 'skill');
    return {
      startSlot: clampedStart,
      length,
      isValid,
      isSkill,
    };
  };

  const handleSlotDragOver = (e: DragEvent<HTMLDivElement>, hoveredSlot: number) => {
    if (disabled || !dragPayload) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = dragPayload.source === 'sequence' ? 'move' : 'copy';
    setDropPreview(computeDropPreview(hoveredSlot, dragPayload));
  };

  const handleItemDragOver = (e: DragEvent<HTMLDivElement>, item: SequenceItem) => {
    if (disabled || !dragPayload) {
      return;
    }
    const slotCount = getItemSlotCount(item);
    const rect = e.currentTarget.getBoundingClientRect();
    const relativeX = Math.max(0, e.clientX - rect.left);
    const subOffset = Math.min(
      slotCount - 1,
      Math.floor(relativeX / (SLOT_WIDTH_PX + SLOT_GAP_PX)),
    );
    handleSlotDragOver(e, item.startSlot + subOffset);
  };

  const handleSlotDrop = (e: DragEvent<HTMLDivElement>, fallbackSlot: number) => {
    if (disabled || !dragPayload) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const preview = dropPreview ?? computeDropPreview(fallbackSlot, dragPayload);
    if (preview.isValid) {
      if (dragPayload.source === 'sequence') {
        moveSequenceItemToSlot(dragPayload.uid, preview.startSlot);
      } else {
        const nextItem = buildPaletteSequenceItem(dragPayload, preview.startSlot);
        if (nextItem) {
          onItemsChange([...items, nextItem]);
        }
      }
    }
    clearDragState();
  };

  const handlePaletteDrop = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !dragPayload) {
      return;
    }
    e.preventDefault();
    if (dragPayload.source === 'sequence') {
      removeItemByUid(dragPayload.uid);
    }
    clearDragState();
  };

  const handleAutoFill = () => {
    const defaultCommands = createDefaultCommandSequence(config);
    onItemsChange(
      defaultCommands.map((cmd, idx) => ({
        uid: createSequenceUid(),
        startSlot: idx,
        kind: 'command',
        commandType: cmd,
      })),
    );
  };

  const itemByStartSlot = new Map<number, SequenceItem>();
  for (const item of items) {
    itemByStartSlot.set(item.startSlot, item);
  }

  const slotNodes: ReactNode[] = [];
  let cursor = 0;
  while (cursor < totalSlots) {
    const item = itemByStartSlot.get(cursor);
    if (item) {
      const slotCount = getItemSlotCount(item);
      const itemEndSlot = item.startSlot + slotCount - 1;
      const isBeingDragged = dragPayload?.source === 'sequence' && dragPayload.uid === item.uid;
      const isCollidingWithPreview =
        dropPreview !== null &&
        !dropPreview.isValid &&
        dropPreview.startSlot <= itemEndSlot &&
        dropPreview.startSlot + dropPreview.length - 1 >= item.startSlot;

      if (item.kind === 'command') {
        const cmdDef = config.commands[item.commandType];
        const epCost = config.ep.commandCost[item.commandType];
        slotNodes.push(
          <div
            key={item.uid}
            draggable={!disabled}
            onDragStart={(e) =>
              handleDragStart(e, { source: 'sequence', uid: item.uid, length: 1 })
            }
            onDragOver={(e) => handleItemDragOver(e, item)}
            onDrop={(e) => handleSlotDrop(e, item.startSlot)}
            onDragEnd={clearDragState}
            style={{ width: `${SLOT_WIDTH_PX}px` }}
            className={`relative flex shrink-0 select-none flex-col justify-center rounded-lg border-2 p-2 shadow-xs transition-opacity duration-150 ${
              disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
            } ${COMMAND_COLOR_CLASSES[item.commandType]} ${
              isBeingDragged ? 'scale-95 opacity-40' : ''
            } ${isCollidingWithPreview ? 'ring-2 ring-red-500' : ''}`}
          >
            <button
              type="button"
              draggable={false}
              className={REMOVE_CIRCLE_BTN_CLASS}
              disabled={disabled}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                removeItemByUid(item.uid);
              }}
              title="移除指令"
            >
              ×
            </button>
            <div className="my-1 text-center">
              <div className="font-mono text-base leading-tight font-bold">{item.commandType}</div>
              <div className="truncate text-[11px] font-medium opacity-90">{cmdDef.name}</div>
            </div>
            {epCost > 0 && (
              <div className="text-center font-mono text-[10px] opacity-75">EP {epCost}</div>
            )}
          </div>,
        );
      } else {
        const skill = findSkill(item.skillId);
        const skillName = skill?.name ?? item.skillId;
        const mpCost = skill?.mpCost ?? 0;

        slotNodes.push(
          <div
            key={item.uid}
            draggable={!disabled}
            onDragStart={(e) =>
              handleDragStart(e, { source: 'sequence', uid: item.uid, length: slotCount })
            }
            onDragOver={(e) => handleItemDragOver(e, item)}
            onDrop={(e) => handleSlotDrop(e, item.startSlot)}
            onDragEnd={clearDragState}
            className={`relative flex shrink-0 select-none flex-col rounded-xl border-2 p-1.5 shadow-xs transition-opacity duration-150 ${
              disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
            } ${SKILL_COLOR_CLASS} ${
              isBeingDragged ? 'scale-95 opacity-40' : ''
            } ${isCollidingWithPreview ? 'ring-2 ring-red-500' : ''}`}
          >
            <button
              type="button"
              draggable={false}
              className={REMOVE_CIRCLE_BTN_CLASS}
              disabled={disabled}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                removeItemByUid(item.uid);
              }}
              title="移除招式"
            >
              ×
            </button>
            <div className="mb-1 flex items-center gap-1.5 pr-6 pl-0.5 text-[11px] font-bold">
              <span className="text-cmd-skill">✦ {skillName}</span>
              {mpCost > 0 && (
                <span className="font-mono text-[10px] font-normal text-fg">MP {mpCost}</span>
              )}
            </div>
            <div className="flex flex-nowrap items-stretch gap-2">
              {item.sequence.map((seqCmd, seqIdx) => {
                const cmdDef = config.commands[seqCmd];
                const cmdEpCost = config.ep.commandCost[seqCmd];
                return (
                  <div
                    key={`${item.uid}-${seqIdx}`}
                    style={{ width: `${SLOT_WIDTH_PX}px` }}
                    className={`flex shrink-0 flex-col justify-center rounded-lg border-2 p-2 text-center ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                  >
                    <div className="my-1">
                      <div className="font-mono text-base leading-tight font-bold">{seqCmd}</div>
                      <div className="truncate text-[11px] font-medium opacity-90">
                        {cmdDef.name}
                      </div>
                    </div>
                    {cmdEpCost > 0 && (
                      <div className="font-mono text-[10px] opacity-75">EP {cmdEpCost}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
        );
      }

      cursor += slotCount;
      continue;
    }

    const slotIndex = cursor;
    const isInPreview =
      dropPreview !== null &&
      slotIndex >= dropPreview.startSlot &&
      slotIndex < dropPreview.startSlot + dropPreview.length;

    let previewClass = 'border-border/70 bg-bg/50 text-fg/60';
    if (isInPreview && dropPreview) {
      if (!dropPreview.isValid) {
        previewClass = 'border-red-500 bg-red-500/20 text-red-600 dark:text-red-400';
      } else if (dropPreview.isSkill) {
        previewClass = 'border-cmd-skill bg-cmd-skill/25 text-fg-heading';
      } else {
        previewClass = 'border-accent bg-accent-bg/40 text-accent';
      }
    }

    slotNodes.push(
      <div
        key={`empty-slot-${slotIndex}`}
        style={{ width: `${SLOT_WIDTH_PX}px` }}
        onDragOver={(e) => handleSlotDragOver(e, slotIndex)}
        onDrop={(e) => handleSlotDrop(e, slotIndex)}
        className={`flex shrink-0 flex-col items-center justify-center rounded-lg border-2 border-dashed p-2 text-center transition-colors duration-150 ${previewClass}`}
      >
        <span className="text-[11px]">
          {isInPreview && dropPreview?.isValid ? '放置於此' : '空槽位'}
        </span>
      </div>,
    );
    cursor += 1;
  }

  const totalRemainingCommands = COMMAND_TYPES.reduce(
    (sum, cmd) => sum + Math.max(0, remainingPool[cmd]),
    0,
  );

  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={PANEL_TITLE_CLASS}>{label} 謀略規劃</h3>
        <div className="flex flex-wrap items-center gap-2">
          <span className={usedSlots === totalSlots ? BADGE_SUCCESS_CLASS : BADGE_WARN_CLASS}>
            已排 {usedSlots} / {totalSlots} 格
          </span>
          <button
            type="button"
            className={BTN_SM_CLASS}
            disabled={disabled}
            onClick={handleAutoFill}
          >
            自動填入
          </button>
          <button
            type="button"
            className={BTN_SM_CLASS}
            disabled={disabled || items.length === 0}
            onClick={() => onItemsChange([])}
          >
            清空
          </button>
        </div>
      </div>

      {/* 上方：指令順序軌（由左到右，單行不換行，支援任意空槽位放置） */}
      <div className={`mb-1.5 flex items-center justify-between ${MUTED_TEXT_CLASS}`}>
        <span>指令順序（由左至右依序交鋒，可拖曳至任意槽位或拖出移除）</span>
      </div>
      <div
        className="mb-4 flex min-h-[96px] flex-nowrap items-stretch gap-2 overflow-x-auto rounded-xl border-2 border-dashed border-border bg-code-bg p-2.5"
        onDragOver={(e) => {
          if (!disabled && dragPayload) {
            e.preventDefault();
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDropPreview(null);
          }
        }}
        onDrop={(e) => {
          if (dropPreview) {
            handleSlotDrop(e, dropPreview.startSlot);
          } else {
            clearDragState();
          }
        }}
      >
        {slotNodes}
      </div>

      {/* 下方：指令集（依剩餘數量一塊塊顯示，含基礎指令與銀色招式卡） */}
      <div
        className={`rounded-xl border p-3 transition-colors duration-150 ${
          isOverRemoveZone && dragPayload?.source === 'sequence'
            ? 'border-red-500 bg-red-500/10'
            : 'border-border bg-code-bg/40'
        }`}
        onDragOver={(e) => {
          if (disabled || dragPayload?.source !== 'sequence') {
            return;
          }
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setIsOverRemoveZone(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsOverRemoveZone(false);
          }
        }}
        onDrop={handlePaletteDrop}
      >
        <div
          className={`mb-2 flex flex-wrap items-center justify-between gap-2 ${MUTED_TEXT_CLASS}`}
        >
          <span>指令集（點一下加入順序，或拖曳至上方任意槽位）</span>
          {dragPayload?.source === 'sequence' && (
            <span className="font-semibold text-red-600 dark:text-red-400">
              拖曳至此區域放開即可移除
            </span>
          )}
        </div>

        {totalRemainingCommands === 0 ? (
          <div className={`py-2 ${MUTED_TEXT_CLASS}`}>指令庫已全數排入上方序列。</div>
        ) : (
          <>
            <div className="mb-2.5 flex flex-wrap gap-2">
              {COMMAND_TYPES.flatMap((cmd) => {
                const count = Math.max(0, remainingPool[cmd]);
                const def = config.commands[cmd];
                const epCost = config.ep.commandCost[cmd];
                const hasEnoughEp = epCost <= availableEp;
                const hasFreeSlot = findFirstAvailableSlot(items, 1, totalSlots) !== null;
                const canAdd = !disabled && hasEnoughEp && hasFreeSlot;

                return Array.from({ length: count }, (_, copyIdx) => (
                  <button
                    key={`${cmd}-copy-${copyIdx}`}
                    type="button"
                    draggable={canAdd}
                    onDragStart={(e) =>
                      handleDragStart(e, { source: 'palette-command', commandType: cmd, length: 1 })
                    }
                    onDragEnd={clearDragState}
                    disabled={!canAdd}
                    onClick={() => addCommand(cmd)}
                    title={!hasEnoughEp ? 'EP 不足' : !hasFreeSlot ? '沒有空槽位' : undefined}
                    className={`flex flex-col items-start rounded-lg border-2 px-2.5 py-1.5 text-left text-xs transition-all duration-150 ${
                      canAdd
                        ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-95 active:scale-95'
                        : 'cursor-not-allowed opacity-45'
                    } ${COMMAND_COLOR_CLASSES[cmd]} ${!hasEnoughEp ? 'border-red-500/70!' : ''}`}
                  >
                    <div className="flex items-center gap-1.5 font-mono font-bold">
                      <span>{cmd}</span>
                      <span className="font-sans font-semibold">{def.name}</span>
                    </div>
                    {(epCost > 0 || !hasEnoughEp) && (
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                        {epCost > 0 && <span className="opacity-80">EP {epCost}</span>}
                        {!hasEnoughEp && (
                          <span className="font-sans font-semibold text-red-600 dark:text-red-400">
                            EP 不足
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                ));
              })}
            </div>

            {config.skills.some(
              (skill) => countPossibleSkillFormations(skill.sequence, remainingPool) > 0,
            ) && (
              <div>
                <div className={`mb-1.5 ${MUTED_TEXT_CLASS}`}>連攜招式（一整塊連續指令）：</div>
                <div className="flex flex-wrap gap-2">
                  {config.skills.flatMap((skill) => {
                    const formationCount = countPossibleSkillFormations(
                      skill.sequence,
                      remainingPool,
                    );
                    if (formationCount <= 0) {
                      return [];
                    }
                    const epCost = getSequenceEpCost(skill.sequence, config);
                    const hasEnoughMp = skill.mpCost <= availableMp;
                    const hasEnoughEp = epCost <= availableEp;
                    const hasFreeSlot =
                      findFirstAvailableSlot(items, skill.sequence.length, totalSlots) !== null;
                    const canAdd = !disabled && hasEnoughMp && hasEnoughEp && hasFreeSlot;
                    const shortageLabel = !hasEnoughMp
                      ? 'MP 不足'
                      : !hasEnoughEp
                        ? 'EP 不足'
                        : !hasFreeSlot
                          ? '連續空位不足'
                          : null;

                    return Array.from({ length: formationCount }, (_, copyIdx) => (
                      <button
                        key={`${skill.id}-copy-${copyIdx}`}
                        type="button"
                        draggable={canAdd}
                        onDragStart={(e) =>
                          handleDragStart(e, {
                            source: 'palette-skill',
                            skillId: skill.id,
                            length: skill.sequence.length,
                          })
                        }
                        onDragEnd={clearDragState}
                        disabled={!canAdd}
                        onClick={() => addSkill(skill)}
                        title={shortageLabel ?? undefined}
                        className={`flex flex-col items-start rounded-lg border-2 px-2.5 py-1.5 text-left text-xs transition-all duration-150 ${SKILL_COLOR_CLASS} ${
                          canAdd
                            ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-95 active:scale-95'
                            : 'cursor-not-allowed opacity-45'
                        } ${!hasEnoughMp || !hasEnoughEp ? 'border-red-500/70!' : ''}`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span className="text-cmd-skill">✦ {skill.name}</span>
                          <span className="inline-flex items-center gap-1">
                            {skill.sequence.map((seqCmd, seqIdx) => (
                              <span
                                key={`${skill.id}-${copyIdx}-${seqIdx}`}
                                className={`rounded border px-1 font-mono text-[11px] font-bold ${COMMAND_COLOR_CLASSES[seqCmd]}`}
                              >
                                {seqCmd}
                              </span>
                            ))}
                          </span>
                        </div>
                        {(skill.mpCost > 0 || epCost > 0 || shortageLabel) && (
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-fg">
                            {(skill.mpCost > 0 || epCost > 0) && (
                              <span>
                                {[
                                  skill.mpCost > 0 ? `MP ${skill.mpCost}` : '',
                                  epCost > 0 ? `EP ${epCost}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' | ')}
                              </span>
                            )}
                            {shortageLabel && (
                              <span className="font-sans font-semibold text-red-600 dark:text-red-400">
                                {shortageLabel}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    ));
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!livePlan.isValid && (
        <ul className="mt-2 mb-0 pl-[18px] text-xs text-red-600 dark:text-red-400">
          {livePlan.validationErrors.map((err, i) => (
            <li key={`${err.code}-${i}`}>{err.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
