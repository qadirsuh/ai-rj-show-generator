import React, { useEffect, useState } from "react";
import {
  Bot, CloudSun, Newspaper, Music, Megaphone, ShieldCheck, ShieldAlert,
  Loader2, ChevronDown, ChevronUp, ExternalLink, AlertTriangle, Wrench,
} from "lucide-react";
import { AgentTraceStep } from "../types";

const TOOL_META: Record<string, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  get_weather: { label: "Checked live weather", Icon: CloudSun },
  get_local_news: { label: "Searched today's local news", Icon: Newspaper },
  search_song_library: { label: "Browsed the song library", Icon: Music },
  get_sponsor_bookings: { label: "Pulled sponsor bookings", Icon: Megaphone },
  submit_rundown: { label: "Submitted rundown to station rules check", Icon: ShieldCheck },
};

interface AgentTracePanelProps {
  steps: AgentTraceStep[];
  isRunning: boolean;
  thinkingTurn: number | null;
  startedAt: number | null;
  fallbackReason?: string | null;
}

export function AgentTracePanel({ steps, isRunning, thinkingTurn, startedAt, fallbackReason }: AgentTracePanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!isRunning) return;
    setExpanded(true);
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [isRunning]);

  if (!isRunning && steps.length === 0 && !fallbackReason) return null;

  const elapsed = startedAt ? Math.max(0, Math.round(((isRunning ? now : Date.now()) - startedAt) / 1000)) : null;
  const rejections = steps.filter(s => s.tool === "submit_rundown" && !s.ok).length;
  const turns = steps.length ? Math.max(...steps.map(s => s.turn)) : 0;

  return (
    <section
      id="agent-trace-panel"
      aria-live="polite"
      className="bg-slate-900/70 border border-slate-800/90 rounded-xl overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-800/40 transition"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`p-1.5 rounded-lg border ${isRunning ? "bg-cyan-500/10 border-cyan-500/40" : "bg-slate-800 border-slate-700"}`}>
            <Bot className={`w-4 h-4 ${isRunning ? "text-cyan-300 animate-pulse" : "text-cyan-400"}`} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Program Director Agent</h3>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              {isRunning
                ? `Working… ${steps.length} tool call${steps.length === 1 ? "" : "s"} so far`
                : fallbackReason
                  ? "Agent unavailable — showing fallback rundown"
                  : `${steps.length} tool calls · ${turns} reasoning turns${rejections ? ` · fixed ${rejections} rejected draft${rejections === 1 ? "" : "s"}` : ""}`}
              {elapsed !== null && ` · ${elapsed}s`}
            </p>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>

      {expanded && (
        <ol className="px-4 pb-4 space-y-2">
          {steps.map((step, i) => {
            const meta = TOOL_META[step.tool] ?? { label: step.tool, Icon: Wrench };
            const rejected = step.tool === "submit_rundown" && !step.ok;
            const accepted = step.tool === "submit_rundown" && step.ok;
            const Icon = rejected ? ShieldAlert : meta.Icon;
            const tone = rejected
              ? "border-amber-500/40 bg-amber-950/30"
              : accepted
                ? "border-emerald-500/40 bg-emerald-950/30"
                : !step.ok
                  ? "border-red-500/40 bg-red-950/30"
                  : "border-slate-800 bg-slate-950/50";
            const iconTone = rejected ? "text-amber-300" : accepted ? "text-emerald-300" : !step.ok ? "text-red-300" : "text-cyan-300";

            return (
              <li key={i} className={`border rounded-lg px-3 py-2.5 animate-in fade-in slide-in-from-left-2 ${tone}`}>
                <div className="flex items-start gap-2.5">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconTone}`} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{meta.label}</span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        turn {step.turn} · {step.ms < 1000 ? `${step.ms}ms` : `${(step.ms / 1000).toFixed(1)}s`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed break-words">{step.resultSummary}</p>

                    {step.errors && step.errors.length > 0 && (
                      <ul className="mt-1 space-y-0.5">
                        {step.errors.map((err, j) => (
                          <li key={j} className="text-[11px] text-amber-200/90 flex gap-1.5">
                            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                            <span className="break-words">{err}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {step.sources && step.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {step.sources.map((src, j) => (
                          <a
                            key={j}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-300/90 hover:text-cyan-200 bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 max-w-[14rem]"
                          >
                            <span className="truncate">{src.title || "source"}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}

          {isRunning && (
            <li className="border border-dashed border-cyan-500/30 rounded-lg px-3 py-2.5 flex items-center gap-2.5 text-xs text-cyan-200">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              {thinkingTurn && thinkingTurn > 1 && steps.some(s => s.tool === "get_sponsor_bookings")
                ? "Writing the scripts and scheduling the block…"
                : "Planning next step…"}
              {thinkingTurn && <span className="ml-auto text-[10px] font-mono text-slate-500">turn {thinkingTurn}</span>}
            </li>
          )}

          {fallbackReason && !isRunning && (
            <li className="border border-red-500/40 bg-red-950/30 rounded-lg px-3 py-2.5 text-xs text-red-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="break-words">Agent did not finish ({fallbackReason}). A pre-built fallback rundown is shown instead.</span>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}
