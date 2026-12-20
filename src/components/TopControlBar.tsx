import React from 'react';
import { Eye, EyeOff, FastForward, FileCode2, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { ScenarioPresetId } from '../engine/simulation';
import { Language, ReceptorMode, WorldConfig, WorldType } from '../engine/types';
import { useT } from '../i18n/translations';

interface TopControlBarProps {
  lang: Language;
  setLang: (l: Language) => void;
  config: WorldConfig;
  onUpdateConfig: (partial: Partial<WorldConfig>) => void;
  running: boolean;
  onToggleRun: () => void;
  onStep: () => void;
  onFastRun: () => void;
  onReset: () => void;
  speedMs: number;
  setSpeedMs: (ms: number) => void;
  godsEye: boolean;
  setGodsEye: (v: boolean) => void;
  activePreset: ScenarioPresetId | null;
  onSelectPreset: (id: ScenarioPresetId) => void;
  onOpenLean: () => void;
  tick: number;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  lang,
  setLang,
  config,
  onUpdateConfig,
  running,
  onToggleRun,
  onStep,
  onFastRun,
  onReset,
  speedMs,
  setSpeedMs,
  godsEye,
  setGodsEye,
  activePreset,
  onSelectPreset,
  onOpenLean,
  tick,
}) => {
  const t = useT(lang);

  return (
    <header className="border-b border-slate-800/80 bg-[#0c1220]/95 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center font-mono font-bold text-sm text-white shadow-lg shadow-cyan-500/20">
          Σ
        </div>
        <div>
          <h1 className="text-sm font-semibold text-slate-100 tracking-tight flex items-center gap-2">
            {t('appTitle')}
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-400 border border-slate-700">
              {t('tick')}: {tick}
            </span>
          </h1>
          <p className="text-[11px] text-slate-400">{t('appSubtitle')}</p>
        </div>
      </div>

      {/* World & Receptor Controls */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex rounded-md overflow-hidden border border-slate-700 bg-slate-900">
          {(['Z', 'Q'] as WorldType[]).map((wt) => (
            <button
              key={wt}
              onClick={() => onUpdateConfig({ worldType: wt })}
              className={`px-2.5 py-1 font-mono transition ${
                config.worldType === wt
                  ? 'bg-cyan-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {wt === 'Z' ? t('worldZ') : t('worldQ')}
            </button>
          ))}
        </div>

        <div className="flex rounded-md overflow-hidden border border-slate-700 bg-slate-900">
          {(['separate', 'mixed'] as ReceptorMode[]).map((rm) => (
            <button
              key={rm}
              onClick={() => onUpdateConfig({ receptorMode: rm })}
              className={`px-2.5 py-1 transition ${
                config.receptorMode === rm
                  ? 'bg-indigo-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {rm === 'separate' ? t('modeSeparate') : t('modeMixed')}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-800 bg-slate-900/70 text-slate-300">
          <span>{t('noiseSigma')}:</span>
          <input
            type="range"
            min={0}
            max={0.7}
            step={0.05}
            value={config.sigma}
            onChange={(e) => onUpdateConfig({ sigma: parseFloat(e.target.value) })}
            className="w-16 accent-cyan-500"
          />
          <span className="font-mono text-cyan-300 w-8">{config.sigma.toFixed(2)}</span>
        </label>

        <button
          onClick={() => onUpdateConfig({ noiseFeature: !config.noiseFeature })}
          className={`px-2.5 py-1 rounded-md border transition ${
            config.noiseFeature
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('noiseFeature')}
        </button>
      </div>

      {/* Playback & Actions */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <button
          onClick={onStep}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100"
        >
          <StepForward className="w-3.5 h-3.5 text-cyan-400" />
          {t('tickPlusOne')}
        </button>

        <button
          onClick={onToggleRun}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium border transition ${
            running
              ? 'bg-rose-600/90 hover:bg-rose-500 border-rose-500 text-white'
              : 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-500 text-white'
          }`}
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? t('pause') : t('play')}
        </button>

        <select
          value={speedMs}
          onChange={(e) => setSpeedMs(Number(e.target.value))}
          className="bg-slate-900 border border-slate-700 rounded-md px-1.5 py-1.5 text-slate-300 font-mono"
        >
          <option value={500}>1x</option>
          <option value={200}>2.5x</option>
          <option value={60}>8x</option>
        </select>

        <button
          onClick={onFastRun}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
        >
          <FastForward className="w-3.5 h-3.5 text-indigo-400" />
          {t('fastRun')}
        </button>

        <button
          onClick={onReset}
          className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
          title={t('reset')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-slate-800 mx-0.5" />

        <select
          value={activePreset ?? ''}
          onChange={(e) => {
            const val = Number(e.target.value) as ScenarioPresetId;
            if (val) onSelectPreset(val);
          }}
          className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1.5 text-slate-200"
        >
          <option value="" disabled>
            {t('preset')}...
          </option>
          <option value={1}>{t('preset1')}</option>
          <option value={2}>{t('preset2')}</option>
          <option value={3}>{t('preset3')}</option>
          <option value={4}>{t('preset4')}</option>
        </select>

        <button
          onClick={() => setGodsEye(!godsEye)}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md border transition ${
            godsEye
              ? 'bg-violet-600/25 border-violet-500/60 text-violet-200'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          {godsEye ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {t('godsEye')}
        </button>

        <button
          onClick={onOpenLean}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/50 text-cyan-200"
        >
          <FileCode2 className="w-3.5 h-3.5" />
          {t('exportLean')}
        </button>

        <button
          onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
          className="px-2 py-1.5 rounded-md bg-slate-900 border border-slate-700 font-mono text-slate-200 hover:border-slate-500"
        >
          {lang.toUpperCase()}
        </button>
      </div>
    </header>
  );
};
