// Popup version of the live agent map: opens when the producer presses Generate show, so the
// run is the centre of attention. The same map stays in the Program Director panel on the page.

import { useEffect, useRef, useState } from "react";
import { Bot, CheckCircle2, Square, X } from "lucide-react";
import { AgentFlowGraph, FlowEvent, VoiceStatus } from "./AgentFlowGraph";

interface AgentFlowModalProps {
  open: boolean;
  onClose: () => void;
  /** Stops the run (the modal asks for confirmation first). */
  onStop: () => void;
  isRunning: boolean;
  toolCalls: number;
  startedAt: number | null;
  stopped?: boolean;
  fallbackReason?: string | null;
  flowEvents: FlowEvent[];
  runKey: number;
  voiceStatus: VoiceStatus;
}

export function AgentFlowModal({
  open, onClose, onStop, isRunning, toolCalls, startedAt, stopped, fallbackReason, flowEvents, runKey, voiceStatus,
}: AgentFlowModalProps) {
  const [now, setNow] = useState(Date.now());
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Tick the elapsed timer while the agent works; freeze it when the run ends.
  useEffect(() => {
    if (!isRunning) {
      setEndedAt(t => t ?? Date.now());
      return;
    }
    setEndedAt(null);
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isRunning]);

  useEffect(() => setConfirmStop(false), [runKey, isRunning]);

  // Escape closes; the page behind does not scroll while the popup is open.
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") (confirmStop ? setConfirmStop(false) : onClose());
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, confirmStop]);

  if (!open) return null;

  const elapsed = startedAt ? Math.max(0, Math.round(((isRunning ? now : endedAt ?? now) - startedAt) / 1000)) : null;
  const done = !isRunning && !stopped;
  const status = isRunning
    ? `Working… ${toolCalls} tool call${toolCalls === 1 ? "" : "s"} so far`
    : stopped
      ? "Stopped. Nothing from this run was kept."
      : fallbackReason
        ? "Agent unavailable — a ready-made show was loaded instead"
        : voiceStatus === "working"
          ? "Show written — recording the RJ voice…"
          : "Your show is ready";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#04050d]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-flow-modal-title"
        id="agent-flow-modal"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-5xl max-h-full overflow-y-auto rounded-2xl border border-indigo-300/15 bg-[#0b0e26]/90 shadow-[0_30px_120px_rgba(40,40,120,0.45)]"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`p-1.5 rounded-lg border ${isRunning ? "bg-cyan-500/10 border-cyan-500/40" : "bg-slate-800 border-slate-700"}`}>
              {done && !fallbackReason ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <Bot className={`w-4 h-4 ${isRunning ? "text-cyan-300 animate-pulse" : "text-cyan-400"}`} />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="agent-flow-modal-title" className="text-sm font-semibold text-white">
                Program Director agent — producing your show
              </h2>
              <p role="status" className="text-xs text-slate-400 truncate">
                {status}
                {elapsed !== null && ` · ${elapsed}s`}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close the agent map"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 sm:px-5">
          <AgentFlowGraph runKey={runKey} events={flowEvents} voiceStatus={voiceStatus} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-[11px] text-slate-500">
            {isRunning ? "You can close this — the agent keeps working and the map stays on the page." : "The same map stays on the page below."}
          </p>
          <div className="flex items-center gap-2">
            {isRunning &&
              (confirmStop ? (
                <>
                  <span className="text-xs text-amber-300">Stop producing this show?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmStop(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 border border-slate-700 hover:bg-slate-800 transition"
                  >
                    Keep producing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmStop(false);
                      onStop();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition"
                  >
                    Stop
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmStop(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-300 border border-red-500/30 hover:bg-red-500/10 transition"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </button>
              ))}
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                isRunning ? "text-slate-200 border border-slate-700 hover:bg-slate-800" : "text-white bg-blue-600 hover:bg-blue-500"
              }`}
            >
              {isRunning ? "Hide" : done ? "Open the show" : "Close"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
