import React from 'react';
import { ScenarioPresetId } from '../engine/simulation';
import { DemiurgeState, Language } from '../engine/types';
import { useT } from '../i18n/translations';

interface StoryBannerProps {
  lang: Language;
  tick: number;
  isBabbling: boolean;
  preset: ScenarioPresetId | null;
  state: DemiurgeState;
}

export const StoryBanner: React.FC<StoryBannerProps> = ({
  lang,
  tick,
  isBabbling,
  preset,
  state,
}) => {
  const t = useT(lang);

  const hasOps = state.functions.length > 0;
  const hasConsts = state.constants.length > 0;
  const hasHypProgress = state.hypotheses.some(
    (h) => h.status === 'testing' || h.status === 'accepted' || h.status === 'refuted'
  );

  const currentStage =
    tick === 0 || isBabbling ? 1 : !hasOps ? 2 : !hasHypProgress && !hasConsts ? 3 : 4;

  const stages = [
    { id: 1, label: t('stage1') },
    { id: 2, label: t('stage2') },
    { id: 3, label: t('stage3') },
    { id: 4, label: t('stage4') },
  ];

  const presetDesc =
    preset === 1
      ? t('preset1Desc')
      : preset === 2
      ? t('preset2Desc')
      : preset === 3
      ? t('preset3Desc')
      : preset === 4
      ? t('preset4Desc')
      : t('storyStartHint');

  return (
    <div className="border-b border-slate-800/70 bg-[#0b101d] px-4 py-2.5">
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <p className="text-xs text-slate-300 leading-relaxed">
          {tick === 0 ? (
            <>
              <span className="text-cyan-300 font-medium">{presetDesc}</span>{' '}
              <span className="text-slate-400">{t('storyStartHint')}</span>
            </>
          ) : (
            presetDesc
          )}
        </p>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {stages.map((s, idx) => {
            const done = currentStage > s.id;
            const active = currentStage === s.id;
            return (
              <React.Fragment key={s.id}>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full border font-medium transition ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                      : done
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
                >
                  {done ? '✓ ' : ''}
                  {s.label}
                </span>
                {idx < stages.length - 1 && <span className="text-slate-700 text-xs">→</span>}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
