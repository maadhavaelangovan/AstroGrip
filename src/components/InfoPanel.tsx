import React, { useState, useEffect } from 'react';
import { ArrowLeft, Send, Sparkles, Info } from 'lucide-react';
import {
  ASTEROID_BELT_INFO,
  type CelestialBodyData,
  type ScaleMode,
} from '../config/astroConfig';
import { AIGuide } from '../engine/AIGuide';

interface InfoPanelProps {
  body: CelestialBodyData;
  scaleMode: ScaleMode;
  aiGuide: AIGuide;
  onBackToOverview: () => void;
}

const SUGGESTED_QUESTIONS = [
  'How big is it?',
  'How many moons does it have?',
  'What is it made of?',
];

export const InfoPanel: React.FC<InfoPanelProps> = ({
  body,
  scaleMode,
  aiGuide,
  onBackToOverview,
}) => {
  const [detailsCollapsed, setDetailsCollapsed] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    setDetailsCollapsed(false);
    setAnswer(null);
    setNotice(null);
    setQuestion('');
  }, [body.id]);

  const handleAsk = async (queryText?: string) => {
    const q = (queryText ?? question).trim();
    if (!q || asking) return;
    setAsking(true);
    setQuestion(q);
    const res = await aiGuide.ask(body, q);
    setAnswer(res.answer);
    setNotice(res.notice ?? null);
    setAsking(false);
  };

  const categoryLabel =
    body.category === 'star'
      ? 'Central Star'
      : body.category === 'dwarf-planet'
        ? 'Dwarf Planet'
        : body.category === 'moon'
          ? 'Natural Satellite'
          : `Planet ${body.orderNumber}`;

  return (
    <aside
      aria-label={`${body.name} information`}
      className="astro-info-panel fixed right-4 top-20 z-20 w-[320px] sm:w-[340px] max-h-[calc(100vh-170px)] overflow-y-auto astro-scroll rounded-2xl border border-white/12 bg-[#0b101b]/88 p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: body.summaryColor }}
            />
            <span>{categoryLabel}</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-white tracking-tight">{body.name}</h2>
        </div>

        <button
          type="button"
          onClick={onBackToOverview}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to overview
        </button>
      </div>

      <button
        type="button"
        className="astro-mobile-details-toggle"
        aria-expanded={!detailsCollapsed}
        onClick={() => setDetailsCollapsed((v) => !v)}
      >
        {detailsCollapsed ? 'Show planet details' : 'Collapse planet details'}
      </button>

      <div className={detailsCollapsed ? 'astro-details-collapsed' : ''}>
        <p className="mt-3 text-sm text-slate-300 leading-relaxed">{body.description}</p>

        {/* Educational data table */}
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] divide-y divide-white/8">
          {body.facts.map((fact) => (
            <div
              key={fact.label}
              className="flex items-baseline justify-between gap-3 px-3.5 py-2.5 text-xs"
            >
              <span className="text-slate-400 shrink-0">{fact.label}</span>
              <span className="text-right font-medium font-mono-tabular text-slate-100">
                {fact.value}
              </span>
            </div>
          ))}
        </div>

        {/* Fun Fact */}
        <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
          <span className="font-semibold text-amber-300">Key Fact: </span>
          {body.funFact}
        </div>

        {/* Asteroid belt note when viewing Mars or Jupiter */}
        {(body.id === 'mars' || body.id === 'jupiter') && (
          <div className="mt-2.5 rounded-xl border border-white/8 bg-white/[0.02] px-3.5 py-2 text-[11px] text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-200">{ASTEROID_BELT_INFO.name}: </span>
            {ASTEROID_BELT_INFO.location} {ASTEROID_BELT_INFO.fact}
          </div>
        )}

        {/* Ask about this planet (AI Guide) */}
        <div className="mt-4 border-t border-white/10 pt-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Ask about {body.name}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask a question about ${body.name}...`}
              className="flex-1 min-w-0 rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-amber-500 p-2 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              aria-label="Send question"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => void handleAsk(sq)}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 hover:border-amber-500/40 hover:text-amber-300 transition-colors cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>

          {asking && (
            <p className="mt-2.5 text-xs text-amber-300">Thinking about {body.name}...</p>
          )}

          {answer && !asking && (
            <div className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs text-slate-200 leading-relaxed">
              {notice && (
                <div className="mb-1.5 text-[11px] font-medium text-amber-300">
                  {notice} — answering from built-in astronomy facts:
                </div>
              )}
              <p>{answer}</p>
            </div>
          )}
        </div>

        {/* Footer educational notes */}
        <div className="mt-4 border-t border-white/10 pt-3 flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
          <div>
            Orbits are drawn as circles for simplicity; real planetary orbits are slightly
            elliptical.{' '}
            {scaleMode === 'true-size'
              ? 'True-size mode scales planets proportionally; the Sun (~109x Earth) and distances remain compressed to stay visible.'
              : 'Hold Open Palm still for 1.5s or press Esc to return to overview.'}
          </div>
        </div>
      </div>
    </aside>
  );
};
