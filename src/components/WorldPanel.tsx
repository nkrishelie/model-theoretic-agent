import React from 'react';
import { Language, MotorVector, ReceptorFrame } from '../engine/types';
import { useT } from '../i18n/translations';

interface WorldPanelProps {
  lang: Language;
  frame: ReceptorFrame | null;
  motor: MotorVector | null;
  godsEye: boolean;
  isBabbling: boolean;
}

function valToColor(v: number): string {
  const clamped = Math.max(-1.5, Math.min(1.5, v)) / 1.5; // [-1, 1]
  if (clamped >= 0) {
    const intensity = Math.round(clamped * 220);
    return `rgb(14, ${80 + Math.round(intensity * 0.6)}, ${160 + Math.round(intensity * 0.4)})`;
  } else {
    const intensity = Math.round(-clamped * 220);
    return `rgb(${120 + Math.round(intensity * 0.55)}, 40, ${90 + Math.round(intensity * 0.3)})`;
  }
}

export const WorldPanel: React.FC<WorldPanelProps> = ({
  lang,
  frame,
  motor,
  godsEye,
  isBabbling,
}) => {
  const t = useT(lang);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t('panel1Title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('panel1Desc')}</p>
        </div>
        {frame && (
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
              frame.isMismatch
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : isBabbling
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : frame.isActiveResponse
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {frame.isMismatch
              ? t('mismatchFrame')
              : isBabbling
              ? t('babbleMode')
              : frame.isActiveResponse
              ? t('activeMode')
              : t('passiveMode')}
          </span>
        )}
      </div>

      {/* Receptor Frame w_t */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-slate-400 flex justify-between">
          <span>{t('receptorVector')}</span>
          {frame && (
            <span className="font-mono text-slate-400">
              ch={frame.channelFlag}
              {frame.noiseColor !== null ? ` · tag=${frame.noiseColor}` : ''}
            </span>
          )}
        </div>
        {frame ? (
          <div className="space-y-1">
            {frame.slots.map((slot, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono text-slate-500 w-5">s{idx}</span>
                <div
                  className="flex-1 grid gap-px h-3.5 rounded overflow-hidden bg-slate-950 p-px border border-slate-800"
                  style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                >
                  {Array.from(slot).map((v, i) => (
                    <div
                      key={i}
                      style={{ backgroundColor: valToColor(v) }}
                      title={`s${idx}[${i}] = ${v.toFixed(3)}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-500 italic py-4 text-center">{t('noDataYet')}</div>
        )}
      </div>

      {/* Motor Vector u_t */}
      <div className="space-y-1">
        <div className="text-[11px] text-slate-400">{t('motorVector')}</div>
        {motor ? (
          <div className="grid grid-cols-8 gap-1 h-3 rounded overflow-hidden bg-slate-950 p-0.5 border border-slate-800">
            {Array.from(motor.vec).map((v, i) => (
              <div
                key={i}
                style={{ backgroundColor: valToColor(v) }}
                title={`u[${i}] = ${v.toFixed(3)}`}
              />
            ))}
          </div>
        ) : (
          <div className="text-[11px] font-mono text-slate-600">— (passive)</div>
        )}
      </div>

      {/* God's Eye Truth Veil */}
      <div
        className={`rounded-lg p-2.5 border text-xs ${
          godsEye
            ? 'bg-violet-950/30 border-violet-500/40 text-violet-200'
            : 'bg-slate-900/60 border-slate-800 text-slate-500'
        }`}
      >
        {godsEye && frame ? (
          <div className="flex items-center justify-between font-mono">
            <span className="text-[11px] text-violet-400">{t('godsEyeLabel')}:</span>
            {frame.godsEye.op === 'mismatch' ? (
              <span className="text-rose-300">∄ y: y + y = {frame.godsEye.z}</span>
            ) : (
              <span className="text-sm font-semibold">
                {frame.godsEye.x} {frame.godsEye.op} {frame.godsEye.y} = {frame.godsEye.z}
              </span>
            )}
          </div>
        ) : (
          <div className="text-[11px] text-center">{t('godsEyeHidden')}</div>
        )}
      </div>
    </section>
  );
};
