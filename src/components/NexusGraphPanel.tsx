import React from 'react';
import { DemiurgeState, Language } from '../engine/types';
import { useT } from '../i18n/translations';

interface NexusGraphPanelProps {
  lang: Language;
  state: DemiurgeState;
}

export const NexusGraphPanel: React.FC<NexusGraphPanelProps> = ({ lang, state }) => {
  const t = useT(lang);

  // Build radial Nexus graph nodes:
  // Center: Sort α
  // Inner ring: Constants (c0, c1) + Functions (F_add, F_mul) + Predicates (R1, R2, Tag)
  // Outer ring: Known objects (O0..O9) + Accepted Axioms
  const cx = 210;
  const cy = 145;

  const sigNodes: { id: string; label: string; kind: 'const' | 'fn' | 'pred' | 'noise'; x: number; y: number }[] = [];
  const rawSigItems: { id: string; label: string; kind: 'const' | 'fn' | 'pred' | 'noise' }[] = [
    ...state.constants.map((c) => ({
      id: `c-${c.symbol}`,
      label: `${c.symbol} (${c.objectSymbol})`,
      kind: 'const' as const,
    })),
    ...state.functions.map((f) => ({
      id: `f-${f.symbol}`,
      label: f.symbol,
      kind: 'fn' as const,
    })),
    ...state.noisePredicates.map((p) => ({
      id: `n-${p}`,
      label: `${p} [noise]`,
      kind: 'noise' as const,
    })),
  ];

  if (rawSigItems.length === 0 && state.knownObjects.length > 0) {
    rawSigItems.push({ id: 'p-R1', label: 'R1', kind: 'pred' });
  }

  rawSigItems.forEach((item, idx) => {
    const angle = (idx / Math.max(1, rawSigItems.length)) * Math.PI * 2 - Math.PI / 2;
    sigNodes.push({
      ...item,
      x: cx + Math.cos(angle) * 68,
      y: cy + Math.sin(angle) * 58,
    });
  });

  const objNodes = state.knownObjects.slice(0, 12).map((o, idx, arr) => {
    const angle = (idx / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 3;
    const isConst = state.constants.some((c) => c.objectSymbol === o);
    return {
      id: o,
      label: o,
      isConst,
      x: cx + Math.cos(angle) * 124,
      y: cy + Math.sin(angle) * 105,
    };
  });

  const latestSnap = state.signatureHistory[state.signatureHistory.length - 1];

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t('panel3Title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('panel3Desc')}</p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
            Σ_{latestSnap?.step ?? 0}
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            {t('autSize')} = {state.autSize}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
            {t('orbits')}: {state.orbits.length}
          </span>
        </div>
      </div>

      {/* Central Nexus SVG Graph */}
      <div className="rounded-lg bg-[#080c14] border border-slate-800/90 overflow-hidden">
        <svg viewBox="0 0 420 290" className="w-full h-64">
          <defs>
            <radialGradient id="nexusGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#080c14" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="420" height="290" fill="url(#nexusGlow)" />

          {/* Edges: Sort -> SigNodes */}
          {sigNodes.map((n) => (
            <line
              key={`e-sort-${n.id}`}
              x1={cx}
              y1={cy}
              x2={n.x}
              y2={n.y}
              stroke={n.kind === 'noise' ? '#f59e0b' : '#334155'}
              strokeWidth="1.2"
              strokeDasharray={n.kind === 'noise' ? '3 2' : undefined}
            />
          ))}

          {/* Edges: Constants -> Object nodes */}
          {state.constants.map((c) => {
            const sNode = sigNodes.find((n) => n.id === `c-${c.symbol}`);
            const oNode = objNodes.find((o) => o.id === c.objectSymbol);
            if (!sNode || !oNode) return null;
            return (
              <line
                key={`e-const-${c.symbol}`}
                x1={sNode.x}
                y1={sNode.y}
                x2={oNode.x}
                y2={oNode.y}
                stroke="#10b981"
                strokeWidth="1.4"
                strokeOpacity="0.7"
              />
            );
          })}

          {/* Edges: Objects -> Sort */}
          {objNodes.map((o) => (
            <line
              key={`e-obj-${o.id}`}
              x1={cx}
              y1={cy}
              x2={o.x}
              y2={o.y}
              stroke="#1e293b"
              strokeWidth="0.8"
            />
          ))}

          {/* Outer object nodes */}
          {objNodes.map((o) => (
            <g key={o.id}>
              <circle
                cx={o.x}
                cy={o.y}
                r={o.isConst ? 11 : 9}
                fill={o.isConst ? '#064e3b' : '#0f172a'}
                stroke={o.isConst ? '#34d399' : '#475569'}
                strokeWidth="1.2"
              />
              <text
                x={o.x}
                y={o.y + 3}
                textAnchor="middle"
                fontSize="8"
                fontFamily="monospace"
                fill={o.isConst ? '#6ee7b7' : '#cbd5e1'}
              >
                {o.label}
              </text>
            </g>
          ))}

          {/* Inner signature nodes */}
          {sigNodes.map((n) => {
            const fill =
              n.kind === 'const'
                ? '#065f46'
                : n.kind === 'fn'
                ? '#1e3a8a'
                : n.kind === 'noise'
                ? '#78350f'
                : '#312e81';
            const stroke =
              n.kind === 'const'
                ? '#34d399'
                : n.kind === 'fn'
                ? '#38bdf8'
                : n.kind === 'noise'
                ? '#fbbf24'
                : '#818cf8';
            return (
              <g key={n.id}>
                <rect
                  x={n.x - 32}
                  y={n.y - 11}
                  width="64"
                  height="22"
                  rx="6"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="1.2"
                />
                <text
                  x={n.x}
                  y={n.y + 3}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="monospace"
                  fill="#f8fafc"
                  fontWeight="600"
                >
                  {n.label}
                </text>
              </g>
            );
          })}

          {/* Central Sort Node */}
          <circle cx={cx} cy={cy} r="20" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.8" />
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            fontSize="11"
            fontFamily="monospace"
            fill="#e0f2fe"
            fontWeight="bold"
          >
            Sort α
          </text>
        </svg>
      </div>

      {/* Signature Lattice Timeline */}
      <div className="space-y-1">
        <div className="text-[11px] text-slate-400">{t('sigTimeline')}</div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {state.signatureHistory.map((snap) => (
            <div
              key={snap.step}
              className={`shrink-0 px-2 py-1 rounded-md border text-[10px] font-mono ${
                snap.event.startsWith('reduct')
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                  : snap.event.startsWith('split')
                  ? 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <div className="font-semibold">
                Σ_{snap.step} (t={snap.tick})
              </div>
              <div className="text-slate-400">
                {snap.event} · |Aut|={snap.autSize}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
