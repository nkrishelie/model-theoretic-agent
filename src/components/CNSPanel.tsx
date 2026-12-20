import React from 'react';
import { ClusterInfo, Language, LatentPoint } from '../engine/types';
import { useT } from '../i18n/translations';

interface CNSPanelProps {
  lang: Language;
  clusters: ClusterInfo[];
  points: LatentPoint[];
  encLoss: number;
  invLoss: number;
  splitRecent: boolean;
  godsEye: boolean;
}

const COLORS = [
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fbbf24',
  '#fb7185',
  '#2dd4bf',
  '#f472b6',
  '#60a5fa',
  '#facc15',
  '#c084fc',
];

function clusterColor(sym: string): string {
  const num = parseInt(sym.replace('O', ''), 10) || 0;
  return COLORS[num % COLORS.length];
}

export const CNSPanel: React.FC<CNSPanelProps> = ({
  lang,
  clusters,
  points,
  encLoss,
  invLoss,
  splitRecent,
  godsEye,
}) => {
  const t = useT(lang);

  // Auto-fit 2D projection to the actual spread of clusters & points
  const allCoords = [
    ...clusters.map((c) => c.centroidLatent),
    ...points.slice(-120).map((p) => p.coords),
  ];
  let maxAbs = 0.25;
  for (const [x, y] of allCoords) {
    maxAbs = Math.max(maxAbs, Math.abs(x), Math.abs(y));
  }
  const scale = 88 / maxAbs;
  const mapX = (v: number) => 150 + v * scale * 1.25;
  const mapY = (v: number) => 110 + v * scale;
  const latestTick = points.length > 0 ? points[points.length - 1].tick : -1;
  const latestTriple = points.filter((p) => p.tick === latestTick);

  return (
    <section
      className={`rounded-xl border p-3.5 flex flex-col gap-2.5 transition-colors ${
        splitRecent
          ? 'border-amber-400 bg-amber-950/20'
          : 'border-slate-800 bg-[#0f1624]'
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t('panel2Title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('panel2Desc')}</p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
          <span className="text-slate-400">
            {t('clustersCount')}: <strong className="text-cyan-300">{clusters.length}</strong>
          </span>
        </div>
      </div>

      {splitRecent && (
        <div className="text-[11px] font-mono px-2 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200">
          ⚡ {t('splitFlash')}
        </div>
      )}

      {/* 2D Latent Projection SVG */}
      <div className="relative rounded-lg bg-[#080c14] border border-slate-800/90 overflow-hidden">
        <svg viewBox="0 0 300 220" className="w-full h-52">
          {/* Grid axes */}
          <line x1="150" y1="8" x2="150" y2="212" stroke="#1e293b" strokeDasharray="3 3" />
          <line x1="8" y1="110" x2="292" y2="110" stroke="#1e293b" strokeDasharray="3 3" />

          {/* Last transition trajectory (s0 -> s1 -> s2) */}
          {latestTriple.length === 3 && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.4"
              strokeOpacity="0.6"
              strokeDasharray="3 2"
              points={latestTriple
                .map((p) => `${mapX(p.coords[0])},${mapY(p.coords[1])}`)
                .join(' ')}
            />
          )}

          {/* Latent history points */}
          {points.slice(-120).map((pt) => (
            <circle
              key={pt.id}
              cx={mapX(pt.coords[0])}
              cy={mapY(pt.coords[1])}
              r={pt.tick === latestTick ? 3.5 : 1.8}
              fill={clusterColor(pt.symbol)}
              fillOpacity={pt.tick === latestTick ? 0.95 : 0.35}
            />
          ))}

          {/* Cluster centroids */}
          {clusters.map((c) => {
            const cx = mapX(c.centroidLatent[0]);
            const cy = mapY(c.centroidLatent[1]);
            const col = clusterColor(c.symbol);
            return (
              <g key={c.symbol}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={10}
                  fill={col}
                  fillOpacity={0.12}
                  stroke={col}
                  strokeOpacity={0.6}
                  strokeWidth={1}
                />
                <text
                  x={cx + 7}
                  y={cy - 5}
                  fontSize="9"
                  fontFamily="monospace"
                  fill={col}
                  fontWeight="bold"
                >
                  {c.symbol}
                  {godsEye
                    ? (() => {
                        const sample = points.find((p) => p.symbol === c.symbol && p.trueLabel);
                        return sample ? `(${sample.trueLabel})` : '';
                      })()
                    : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>
          {t('encLoss')}: <span className="text-emerald-300">{encLoss.toFixed(4)}</span>
        </span>
        <span>
          {t('invLoss')}: <span className="text-indigo-300">{invLoss.toFixed(4)}</span>
        </span>
      </div>
    </section>
  );
};
