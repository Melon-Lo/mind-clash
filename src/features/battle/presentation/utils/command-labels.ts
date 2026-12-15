import type { CommandType } from '../../domain/types/command.ts';

export function getCommandText(commandType: CommandType): string {
  if (commandType === 'AW') return '水攻擊';
  if (commandType === 'AF') return '火攻擊';
  if (commandType === 'AE') return '地攻擊';
  if (commandType === 'D') return '防禦';
  return '破防';
}

export function getCommandShortText(commandType: CommandType): string {
  if (commandType === 'AW') return '水';
  if (commandType === 'AF') return '火';
  if (commandType === 'AE') return '地';
  if (commandType === 'D') return '防禦';
  return '破防';
}

export function getCommandSingleCharText(commandType: CommandType): string {
  if (commandType === 'AW') return '水';
  if (commandType === 'AF') return '火';
  if (commandType === 'AE') return '地';
  if (commandType === 'D') return '防';
  return '破';
}
