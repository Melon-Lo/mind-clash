import { Droplets, Flame, Hammer, Mountain, Shield } from 'lucide-react';

import type { CommandType } from '../../domain/types/command.ts';
import { getCommandText } from '../utils/command-labels.ts';
import { COMMAND_COLOR_CLASSES } from '../utils/ui-styles.ts';

export function CommandLabel({
  commandType,
  className = 'text-xs',
}: {
  readonly commandType: CommandType;
  readonly className?: string;
}) {
  return (
    <span className={`leading-none whitespace-nowrap ${className}`}>
      {getCommandText(commandType)}
    </span>
  );
}

export function CommandLucideIcon({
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

/** 行內指令徽章（Icon + 顏色 + 指令名稱），用於交鋒說明與戰鬥紀錄 */
export function CommandBadge({
  commandType,
  className = '',
}: {
  readonly commandType: CommandType;
  readonly className?: string;
}) {
  return (
    <span
      className={`mx-0.5 inline-flex items-center gap-0.5 rounded border px-1 py-0.5 align-middle text-[11px] leading-none ${COMMAND_COLOR_CLASSES[commandType]} ${className}`}
    >
      <CommandLucideIcon commandType={commandType} className="h-3 w-3 shrink-0" />
      <CommandLabel commandType={commandType} className="text-[11px]" />
    </span>
  );
}
