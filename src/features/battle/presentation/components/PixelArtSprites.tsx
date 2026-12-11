/**
 * FF6 風格我方魔導劍士精靈（朝右站立戰鬥姿態）。
 */
export function HeroPixelSprite({ className = 'h-20 w-20' }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className={className}
      aria-label="我方角色"
    >
      {/* 頭盔與羽飾 */}
      <rect x="9" y="2" width="5" height="2" fill="#e2e8f0" />
      <rect x="7" y="3" width="2" height="2" fill="#38bdf8" />
      <rect x="8" y="4" width="7" height="3" fill="#94a3b8" />
      <rect x="9" y="5" width="5" height="2" fill="#fed7aa" />
      <rect x="12" y="5" width="2" height="1" fill="#0f172a" />
      {/* 披風與藍銀鎧甲 */}
      <rect x="5" y="7" width="4" height="8" fill="#1d4ed8" />
      <rect x="4" y="9" width="2" height="7" fill="#1e3a8a" />
      <rect x="9" y="7" width="6" height="6" fill="#3b82f6" />
      <rect x="10" y="8" width="4" height="4" fill="#cbd5e1" />
      <rect x="9" y="13" width="6" height="2" fill="#eab308" />
      {/* 握劍手臂與魔導光劍 */}
      <rect x="15" y="9" width="3" height="2" fill="#94a3b8" />
      <rect x="17" y="7" width="2" height="4" fill="#eab308" />
      <rect x="18" y="2" width="2" height="6" fill="#67e8f9" />
      <rect x="19" y="3" width="1" height="4" fill="#ecfeff" />
      {/* 腿部與戰靴 */}
      <rect x="9" y="15" width="2" height="5" fill="#1e293b" />
      <rect x="13" y="15" width="2" height="5" fill="#1e293b" />
      <rect x="9" y="20" width="3" height="2" fill="#cbd5e1" />
      <rect x="13" y="20" width="3" height="2" fill="#cbd5e1" />
    </svg>
  );
}

/**
 * FF6 風格敵方暗黑術士精靈（朝左站立戰鬥姿態）。
 */
export function EnemyPixelSprite({ className = 'h-20 w-20' }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className={className}
      aria-label="敵方角色"
    >
      {/* 尖帽與面罩 */}
      <rect x="11" y="1" width="4" height="2" fill="#7f1d1d" />
      <rect x="9" y="3" width="7" height="2" fill="#991b1b" />
      <rect x="8" y="5" width="8" height="2" fill="#b91c1c" />
      <rect x="9" y="7" width="5" height="2" fill="#1e1b4b" />
      <rect x="10" y="7" width="2" height="1" fill="#facc15" />
      {/* 黑紅法袍 */}
      <rect x="9" y="9" width="6" height="7" fill="#312e81" />
      <rect x="10" y="9" width="4" height="6" fill="#dc2626" />
      <rect x="15" y="9" width="4" height="8" fill="#1e1b4b" />
      <rect x="10" y="14" width="4" height="1" fill="#f59e0b" />
      {/* 法杖與紫晶球 */}
      <rect x="6" y="8" width="3" height="2" fill="#6366f1" />
      <rect x="5" y="4" width="2" height="16" fill="#78350f" />
      <rect x="4" y="2" width="4" height="3" fill="#c084fc" />
      <rect x="5" y="3" width="2" height="1" fill="#fae8ff" />
      {/* 長靴 */}
      <rect x="9" y="16" width="2" height="4" fill="#0f172a" />
      <rect x="13" y="16" width="2" height="4" fill="#0f172a" />
      <rect x="8" y="20" width="3" height="2" fill="#475569" />
      <rect x="13" y="20" width="3" height="2" fill="#475569" />
    </svg>
  );
}

/**
 * FF6 風格像素競技場背景（星空遺跡石台）。
 */
export function ArenaPixelBackdrop() {
  return (
    <svg
      viewBox="0 0 320 140"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {/* 夜空漸層帶 */}
      <rect x="0" y="0" width="320" height="30" fill="#090d1f" />
      <rect x="0" y="30" width="320" height="28" fill="#101836" />
      <rect x="0" y="58" width="320" height="24" fill="#18234a" />
      {/* 像素星辰 */}
      <rect x="24" y="12" width="2" height="2" fill="#e2e8f0" />
      <rect x="78" y="22" width="2" height="2" fill="#93c5fd" />
      <rect x="142" y="10" width="2" height="2" fill="#fde047" />
      <rect x="210" y="18" width="2" height="2" fill="#e2e8f0" />
      <rect x="275" y="14" width="2" height="2" fill="#c084fc" />
      <rect x="296" y="36" width="2" height="2" fill="#93c5fd" />
      {/* 遠景遺跡石柱 */}
      <rect x="22" y="42" width="14" height="40" fill="#1e293b" />
      <rect x="20" y="40" width="18" height="4" fill="#334155" />
      <rect x="284" y="38" width="16" height="44" fill="#1e293b" />
      <rect x="282" y="36" width="20" height="4" fill="#334155" />
      <rect x="136" y="52" width="48" height="30" fill="#162038" />
      {/* 地面石磚 */}
      <rect x="0" y="82" width="320" height="58" fill="#1e2436" />
      <rect x="0" y="82" width="320" height="3" fill="#3b4664" />
      <rect x="0" y="100" width="320" height="2" fill="#2a324a" />
      <rect x="0" y="120" width="320" height="2" fill="#2a324a" />
      {/* 中央魔法陣微光 */}
      <rect x="116" y="96" width="88" height="2" fill="#4f46e5" opacity="0.45" />
      <rect x="132" y="112" width="56" height="2" fill="#7c3aed" opacity="0.45" />
    </svg>
  );
}
