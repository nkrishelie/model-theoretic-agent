import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, X } from 'lucide-react';
import { getLeanWebUrl } from '../engine/leanExport';
import { Language } from '../engine/types';
import { useT } from '../i18n/translations';

interface LeanModalProps {
  lang: Language;
  code: string;
  onClose: () => void;
}

export const LeanModal: React.FC<LeanModalProps> = ({ lang, code, onClose }) => {
  const t = useT(lang);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ModelTheoreticAgent.lean';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0c1220] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-100">{t('leanTitle')}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 text-[11px] leading-relaxed bg-violet-950/25 border-b border-slate-800 text-slate-300">
          {lang === 'ru' ? (
            <>
              <span className="font-semibold text-violet-200">Что проверяет Lean 4:</span> не истинность датчиков, а{' '}
              <span className="text-slate-100">дедуктивные следствия</span> (<code className="font-mono text-cyan-200">T ⊢ φ</code>) и{' '}
              <span className="text-slate-100">логические противоречия</span> (<code className="font-mono text-fuchsia-200">T ⊢ ¬φ</code>) между аксиомами — без{' '}
              <code className="font-mono text-emerald-300">sorry</code> и внешних библиотек. На статическом сайте проверка запускается через кнопку{' '}
              <span className="text-cyan-300 font-medium">«Открыть в Lean 4 Web»</span> (<span className="font-mono">live.lean-lang.org</span>).
            </>
          ) : (
            <>
              <span className="font-semibold text-violet-200">What Lean 4 checks:</span> not sensor readings, but{' '}
              <span className="text-slate-100">deductive consequences</span> (<code className="font-mono text-cyan-200">T ⊢ φ</code>) and{' '}
              <span className="text-slate-100">logical impossibilities</span> (<code className="font-mono text-fuchsia-200">T ⊢ ¬φ</code>) — zero{' '}
              <code className="font-mono text-emerald-300">sorry</code>, zero imports. On a public static site, click{' '}
              <span className="text-cyan-300 font-medium">"Open in Lean 4 Web"</span> (<span className="font-mono">live.lean-lang.org</span>) to kernel-check it live.
            </>
          )}
        </div>

        <pre className="p-4 text-xs font-mono text-cyan-200 bg-[#070a12] overflow-x-auto max-h-80">
          {code}
        </pre>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-slate-800 bg-[#0f1624]">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? t('copied') : t('copyCode')}
          </button>

          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            {t('downloadLean')}
          </button>

          <a
            href={getLeanWebUrl(code)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {t('openLeanWeb')}
          </a>
        </div>
      </div>
    </div>
  );
};
