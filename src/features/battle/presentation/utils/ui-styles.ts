import type { CommandType } from '../../domain/types/command.ts';

/**
 * 各指令類型對應的 Tailwind 顏色樣式（對應 index.css 中的 --cmd-* 色票）。
 */
export const COMMAND_COLOR_CLASSES: Readonly<Record<CommandType, string>> = {
  AW: 'border-cmd-aw/50 bg-cmd-aw/12 text-cmd-aw',
  AF: 'border-cmd-af/50 bg-cmd-af/12 text-cmd-af',
  AE: 'border-cmd-ae/50 bg-cmd-ae/12 text-cmd-ae',
  D: 'border-cmd-d/50 bg-cmd-d/12 text-cmd-d',
  B: 'border-cmd-b/50 bg-cmd-b/12 text-cmd-b',
};

export const SKILL_COLOR_CLASS = 'border-cmd-skill/70 text-fg-heading';

export const PANEL_CARD_CLASS = 'border border-border rounded-[10px] p-4 bg-bg mb-4';
export const PANEL_TITLE_CLASS = 'mt-0 mb-3 text-base font-semibold text-fg-heading';
export const TWO_COL_GRID_CLASS = 'grid grid-cols-2 gap-4 max-[960px]:grid-cols-1';
export const MUTED_TEXT_CLASS = 'text-fg text-xs';

export const FIELD_LABEL_CLASS = 'flex flex-col gap-1 text-xs text-fg';
export const FIELD_INPUT_CLASS =
  'py-1.5 px-2 rounded-md border border-border bg-code-bg text-fg-heading font-mono text-[13px] w-full box-border disabled:opacity-60 disabled:cursor-not-allowed';

export const BTN_BASE_CLASS =
  'rounded-md border border-border bg-code-bg text-fg-heading font-medium cursor-pointer transition-colors duration-150 hover:not-disabled:border-accent-border disabled:opacity-45 disabled:cursor-not-allowed';
export const BTN_CLASS = `${BTN_BASE_CLASS} py-[7px] px-3 text-[13px]`;
export const BTN_SM_CLASS = `${BTN_BASE_CLASS} py-1 px-2 text-xs`;
export const BTN_PRIMARY_CLASS =
  'py-[7px] px-3 rounded-md border border-accent bg-accent text-white text-[13px] font-medium cursor-pointer transition-all duration-150 hover:not-disabled:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed';
export const BTN_DANGER_CLASS =
  'border-red-600/45 text-red-600 dark:border-red-400/45 dark:text-red-400 hover:not-disabled:border-red-600 dark:hover:not-disabled:border-red-400';

export const BADGE_BASE_CLASS =
  'inline-flex items-center py-[3px] px-2.5 rounded-full text-xs font-semibold border';
export const BADGE_NEUTRAL_CLASS = `${BADGE_BASE_CLASS} border-border bg-code-bg text-fg-heading`;
export const BADGE_ACCENT_CLASS = `${BADGE_BASE_CLASS} border-accent-border bg-accent-bg text-accent`;
export const BADGE_WARN_CLASS = `${BADGE_BASE_CLASS} border-amber-600 bg-amber-600/15 text-amber-600 dark:border-amber-400 dark:text-amber-400`;
export const BADGE_SUCCESS_CLASS = `${BADGE_BASE_CLASS} border-green-600 bg-green-600/15 text-green-600 dark:border-green-400 dark:text-green-400`;
export const BADGE_DANGER_CLASS = `${BADGE_BASE_CLASS} border-red-600 bg-red-600/15 text-red-600 dark:border-red-400 dark:text-red-400`;
