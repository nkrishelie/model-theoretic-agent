import React, { useState } from 'react';
import { DemiurgeState, Language, TickLogEntry } from '../engine/types';
import { TranslationKey, useT } from '../i18n/translations';
import { MathTex } from './MathTex';

interface DemiurgePanelProps {
  lang: Language;
  state: DemiurgeState;
  logs: TickLogEntry[];
}

type TabId = 'hypotheses' | 'diagram' | 'henkin' | 'log';

export const DemiurgePanel: React.FC<DemiurgePanelProps> = ({ lang, state, logs }) => {
  const t = useT(lang);
  const [tab, setTab] = useState<TabId>('hypotheses');

  const statusBadge = (status: string) => {
    switch (status) {
      case 'accepted':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'refuted':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'testing':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  const statusText = (status: string) => {
    switch (status) {
      case 'accepted':
        return t('hypAccepted');
      case 'refuted':
        return t('hypRefuted');
      case 'testing':
        return t('hypTesting');
      default:
        return t('hypCandidate');
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-3 min-h-[340px]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t('panel4Title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('panel4Desc')}</p>
        </div>
        <div className="flex rounded-md overflow-hidden border border-slate-800 bg-slate-950 text-[11px]">
          {(
            [
              ['hypotheses', t('tabHypotheses')],
              ['diagram', `${t('tabDiagram')} (${state.diagram.length})`],
              ['henkin', `${t('tabHenkin')} (${state.henkinTerms.length})`],
              ['log', `${t('tabLog')} (${logs.length})`],
            ] as [TabId, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-2.5 py-1 transition ${
                tab === id
                  ? 'bg-slate-800 text-cyan-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto max-h-72 pr-1">
        {tab === 'hypotheses' && (
          <div className="grid grid-cols-1 gap-2">
            {state.hypotheses.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-200">
                    {t(h.nameKey as TranslationKey)}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full border font-mono ${statusBadge(
                      h.status
                    )}`}
                  >
                    {statusText(h.status)}
                  </span>
                </div>
                <div className="text-xs text-cyan-200">
                  <MathTex tex={h.formulaLatex} />
                </div>
                {h.deductionSteps.length > 0 && (
                  <div className="pt-1 border-t border-slate-800/80 space-y-0.5 text-[11px] text-slate-400">
                    {h.deductionSteps.map((step, i) => (
                      <div key={i}>
                        <MathTex tex={step} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'diagram' && (
          <div className="flex flex-wrap gap-1.5">
            {state.diagram.length === 0 && (
              <div className="text-xs text-slate-500 italic">{t('noDataYet')}</div>
            )}
            {[...state.diagram]
              .reverse()
              .slice(0, 80)
              .map((a) => (
                <span
                  key={a.id}
                  className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                    a.negated
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                      : a.source === 'active'
                      ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {a.negated ? '¬' : ''}
                  {a.predicate}({a.args.join(', ')})
                </span>
              ))}
          </div>
        )}

        {tab === 'henkin' && (
          <div className="space-y-1.5">
            {state.henkinTerms.length === 0 ? (
              <div className="text-xs text-slate-500 italic">{t('noDataYet')}</div>
            ) : (
              <table className="w-full text-xs font-mono text-left">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="py-1">Closed Term</th>
                    <th className="py-1">Class [t]</th>
                    <th className="py-1">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.henkinTerms.map((ht, i) => (
                    <tr key={i} className="border-b border-slate-900">
                      <td className="py-1.5 text-cyan-300">{ht.term}</td>
                      <td className="py-1.5 text-emerald-300">{ht.classRep}</td>
                      <td className="py-1.5 text-slate-400">
                        {ht.predicted ? 'predicted & verified' : 'observed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'log' && (
          <table className="w-full text-[11px] font-mono text-left">
            <thead>
              <tr className="text-slate-400 border-b border-slate-800">
                <th className="py-1 pr-2">{t('colTick')}</th>
                <th className="py-1 pr-2">{t('colSubgoal')}</th>
                <th className="py-1 pr-2">{t('colFact')}</th>
                <th className="py-1">{t('colVerdict')}</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.tick} className="border-b border-slate-900/80">
                  <td className="py-1 pr-2 text-slate-500">#{l.tick}</td>
                  <td className="py-1 pr-2 text-indigo-300">{l.subgoal}</td>
                  <td className="py-1 pr-2 text-slate-300">{l.fact}</td>
                  <td className="py-1 text-emerald-300">
                    {l.verdict}
                    {l.splitTriggered ? ` ⚡${l.splitTriggered}` : ''}
                    {l.reductTriggered ? ` ✂${l.reductTriggered}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
