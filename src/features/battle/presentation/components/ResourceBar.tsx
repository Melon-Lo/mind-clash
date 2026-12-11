interface ResourceBarProps {
  readonly label: string;
  readonly current: number;
  readonly max: number;
  readonly reserved?: number;
  readonly barColorClass: string;
  readonly compact?: boolean;
}

export function ResourceBar({
  label,
  current,
  max,
  reserved = 0,
  barColorClass,
  compact = false,
}: ResourceBarProps) {
  const safeMax = Math.max(1, max, current);
  const clampedReserved = Math.max(0, reserved);
  const isOverflow = clampedReserved > current;
  const available = Math.max(0, current - clampedReserved);
  const availablePct = Math.min(100, (available / safeMax) * 100);
  const reservedInCurrent = Math.min(current, clampedReserved);
  const reservedPct = Math.min(100 - availablePct, (reservedInCurrent / safeMax) * 100);

  return (
    <div
      className={`rounded-lg border bg-code-bg ${compact ? 'p-2' : 'p-2.5'} ${
        isOverflow ? 'border-red-500/70' : 'border-border'
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-fg-heading">{label}</span>
          {clampedReserved > 0 && (
            <span
              className={`rounded-full border px-1.5 py-0.2 font-mono text-[10px] font-semibold ${
                isOverflow
                  ? 'border-red-500/70 bg-red-500/15 text-red-600 dark:text-red-400'
                  : 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {isOverflow ? `不足（需 ${clampedReserved}）` : `預留 ${clampedReserved}`}
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] text-fg-heading">
          {clampedReserved > 0 ? (
            <>
              可用 <strong>{available}</strong> / {safeMax}
            </>
          ) : (
            <>
              <strong>{current}</strong> / {safeMax}
            </>
          )}
        </span>
      </div>

      <div
        className={`flex w-full overflow-hidden rounded-full border bg-bg ${
          compact ? 'h-2.5' : 'h-3.5'
        } ${isOverflow ? 'border-red-500' : 'border-border'}`}
      >
        {availablePct > 0 && (
          <div
            className={`h-full transition-all duration-200 ${barColorClass}`}
            style={{ width: `${availablePct}%` }}
          />
        )}
        {reservedPct > 0 && (
          <div
            className={`box-border h-full border-2 border-dashed transition-all duration-200 ${
              isOverflow
                ? 'border-red-500 bg-red-500/40'
                : 'border-amber-400 bg-amber-400/40 dark:border-amber-300 dark:bg-amber-300/35'
            }`}
            style={{ width: `${reservedPct}%` }}
            title={`預留 ${clampedReserved}`}
          />
        )}
      </div>
    </div>
  );
}
