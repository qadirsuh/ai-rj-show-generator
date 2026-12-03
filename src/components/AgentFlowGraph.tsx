// Live animated map of a Program Director run: the agent fans out to its tools in parallel,
// their results join at the script, the rules check accepts or sends the draft back, and the
// show is voiced and goes on air. Driven by the agent's streamed events (see AgentStreamEvent).
// Standalone prototype and a reusable-widget prompt live in prototypes/agent-flow/.

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AgentStreamEvent } from "../types";

export type FlowEvent = Exclude<AgentStreamEvent, { type: "done" }> | { type: "done"; fallback?: boolean } | { type: "stopped" };
export type VoiceStatus = "idle" | "working" | "done" | "error";

type NodeId = "brief" | "director" | "weather" | "news" | "songs" | "sponsors" | "writer" | "rules" | "voice" | "onair";
type NodeState = "" | "working" | "done" | "error" | "ok" | "live";
type ToolNode = "weather" | "news" | "songs" | "sponsors";

const MID = 260;
const NODES: Record<NodeId, { x: number; y: number; name: string; sub?: string; place: "above" | "below" | "side" }> = {
  brief: { x: 40, y: MID, name: "Generate show", sub: "pressed by the producer", place: "above" },
  director: { x: 250, y: MID, name: "Program Director", sub: "the agent · Gemini", place: "below" },
  weather: { x: 540, y: 62, name: "Live weather", sub: "Open-Meteo", place: "side" },
  news: { x: 540, y: 178, name: "Today's local news", sub: "Gemini + Google Search", place: "side" },
  songs: { x: 540, y: 342, name: "Song library", sub: "rotation rules", place: "side" },
  sponsors: { x: 540, y: 458, name: "Sponsor bookings", sub: "daypart rules", place: "side" },
  writer: { x: 820, y: MID, name: "Writes Urdu script", sub: "same agent", place: "below" },
  rules: { x: 950, y: MID, name: "Rules check", sub: "validator", place: "above" },
  voice: { x: 1070, y: MID, name: "Voice", sub: "aerab + ElevenLabs", place: "below" },
  onair: { x: 1170, y: MID, name: "On air", place: "above" },
};
const TOOL_NODES: ToolNode[] = ["weather", "news", "songs", "sponsors"];
const TOOL_TO_NODE: Record<string, ToolNode | "rules"> = {
  get_weather: "weather",
  get_local_news: "news",
  search_song_library: "songs",
  get_sponsor_bookings: "sponsors",
  submit_rundown: "rules",
};

const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = (b.x - a.x) * 0.5;
  return `M${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
};
const line = (a: { x: number; y: number }, b: { x: number; y: number }) => `M${a.x} ${a.y} L ${b.x} ${b.y}`;

const PATHS: Record<string, string> = {
  "brief-director": line(NODES.brief, NODES.director),
  "writer-rules": line(NODES.writer, NODES.rules),
  "rules-voice": line(NODES.rules, NODES.voice),
  "voice-onair": line(NODES.voice, NODES.onair),
};
TOOL_NODES.forEach(t => {
  PATHS[`director-${t}`] = curve(NODES.director, NODES[t]);
  PATHS[`${t}-writer`] = curve(NODES[t], NODES.writer);
});
const MAIN_PATHS = new Set(["brief-director", "writer-rules", "rules-voice", "voice-onair"]);

// Short, glanceable status lines from the agent's step summaries.
function shortStatus(node: NodeId, summary: string, ok: boolean, errors?: string[]): string {
  if (!ok) return node === "rules" ? `rejected · ${errors?.length || 1} issue${(errors?.length || 1) === 1 ? "" : "s"}` : "failed";
  if (node === "weather") return summary.split(": ")[1]?.split(", ").slice(0, 2).join(" · ") || "done";
  if (node === "news") {
    const m = summary.match(/(\d+) local items? from (\d+)/);
    return m ? `${m[1]} items · ${m[2]} sources` : summary.split(" — ")[0].slice(0, 26);
  }
  if (node === "sponsors") {
    const m = summary.match(/(\d+ of \d+)/);
    return m ? `${m[1]} eligible` : "done";
  }
  if (node === "rules") {
    const m = summary.match(/(\d+)s block/);
    return m ? `accepted · ${m[1]}s` : "accepted";
  }
  return summary.length > 26 ? summary.slice(0, 25) + "…" : summary;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

interface AgentFlowGraphProps {
  /** Changes for every new agent run; the map resets. */
  runKey: number;
  events: FlowEvent[];
  voiceStatus: VoiceStatus;
}

export function AgentFlowGraph({ runKey, events, voiceStatus }: AgentFlowGraphProps) {
  const [nodes, setNodes] = useState<Record<NodeId, { state: NodeState; status: string }>>(() => blankNodes());
  const [lit, setLit] = useState<Set<string>>(new Set());
  const [flowing, setFlowing] = useState<Set<string>>(new Set());
  const [turn, setTurn] = useState<number | null>(null);
  const [voiceReached, setVoiceReached] = useState(false);
  const [halted, setHalted] = useState<"" | "stopped" | "fallback">("");
  // Unique SVG ids: the map can be on the page and in the popup at the same time.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const glowId = `af-glow-${uid}`;
  const fadeId = `af-main-fade-${uid}`;

  const railRefs = useRef<Record<string, SVGPathElement | null>>({});
  const photonLayer = useRef<SVGGElement | null>(null);
  const processed = useRef(0);
  const generation = useRef(0);
  const chains = useRef<Record<string, Promise<void>>>({});
  const drafts = useRef(0);
  const reduceMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    []
  );

  const setNode = (id: NodeId, state: NodeState, status?: string) =>
    setNodes(prev => ({ ...prev, [id]: { state, status: status ?? prev[id].status } }));
  const light = (id: string) => setLit(prev => new Set(prev).add(id));
  const setFlow = (id: string, on: boolean) =>
    setFlowing(prev => {
      const next = new Set(prev);
      on ? next.add(id) : next.delete(id);
      return next;
    });

  // A dot with a short trail travels along a rail; resolves when it arrives.
  const photon = (pathId: string, color = "var(--af-cyan)", dur = 750, reverse = false): Promise<void> => {
    const gen = generation.current;
    const path = railRefs.current[pathId];
    const layer = photonLayer.current;
    if (!path || !layer || reduceMotion) {
      light(pathId);
      return Promise.resolve();
    }
    const NS = "http://www.w3.org/2000/svg";
    const L = path.getTotalLength();
    const trail = document.createElementNS(NS, "path");
    trail.setAttribute("d", path.getAttribute("d")!);
    trail.setAttribute("class", "af-trail");
    trail.setAttribute("stroke", color);
    const dot = document.createElementNS(NS, "circle");
    dot.setAttribute("r", "3.4");
    dot.setAttribute("fill", color);
    dot.setAttribute("filter", `url(#${glowId})`);
    layer.append(trail, dot);
    const TRAIL = 70;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3) * (1 - 0.15 * t);
    return new Promise(resolve => {
      const start = performance.now();
      const frame = (now: number) => {
        if (gen !== generation.current) {
          trail.remove();
          dot.remove();
          return resolve();
        }
        const t = Math.min(1, (now - start) / dur);
        const travelled = ease(t) * L;
        const pos = reverse ? L - travelled : travelled;
        const p = path.getPointAtLength(pos);
        dot.setAttribute("cx", String(p.x));
        dot.setAttribute("cy", String(p.y));
        const seg = Math.min(TRAIL, travelled);
        trail.setAttribute("stroke-dasharray", `${seg} ${L + TRAIL}`);
        trail.setAttribute("stroke-dashoffset", String(reverse ? -pos : -(pos - seg)));
        trail.setAttribute("stroke-opacity", (0.9 * (1 - t * 0.6)).toFixed(2));
        if (t < 1) return void requestAnimationFrame(frame);
        dot.remove();
        trail.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 }).onfinish = () => trail.remove();
        light(pathId);
        resolve();
      };
      requestAnimationFrame(frame);
    });
  };

  // Queue animation work per node so events that arrive in a burst still play in order.
  const queue = (key: string, work: () => Promise<void> | void, after: string[] = []) => {
    const gen = generation.current;
    const deps = [chains.current[key] ?? Promise.resolve(), ...after.map(k => chains.current[k] ?? Promise.resolve())];
    chains.current[key] = Promise.all(deps)
      .then(() => (gen === generation.current ? work() : undefined))
      .catch(() => undefined);
  };

  const reset = () => {
    generation.current++;
    processed.current = 0;
    chains.current = {};
    drafts.current = 0;
    photonLayer.current?.replaceChildren();
    setNodes(blankNodes());
    setLit(new Set());
    setFlowing(new Set());
    setTurn(null);
    setVoiceReached(false);
    setHalted("");
  };

  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  useEffect(() => {
    if (events.length < processed.current) reset();
    const fresh = events.slice(processed.current);
    processed.current = events.length;

    for (const ev of fresh) {
      if (ev.type === "thinking") {
        setTurn(ev.turn);
        if (ev.turn === 1) {
          queue("director", async () => {
            setNode("brief", "done", "");
            await photon("brief-director", "var(--af-core)", 800);
            setNode("director", "working", "planning…");
          });
        } else {
          // Later turns: the agent is writing (or rewriting) once every tool result has arrived.
          queue("writer", () => {
            setNode("director", "working", `turn ${ev.turn}`);
            setNode("writer", "working", drafts.current ? "rewriting…" : "writing in Urdu…");
          }, [...TOOL_NODES, "rules"]);
        }
      } else if (ev.type === "tool_start") {
        const node = TOOL_TO_NODE[ev.tool];
        if (!node) continue;
        if (node === "rules") {
          queue("rules", async () => {
            drafts.current++;
            setNode("writer", "done", `draft ${drafts.current}`);
            await photon("writer-rules", "var(--af-cyan)", 600);
            setNode("rules", "working", "checking…");
          }, [...TOOL_NODES, "writer"]);
        } else {
          queue(node, async () => {
            setNode("director", "done", ev.turn === 1 ? "tools in parallel" : `turn ${ev.turn}`);
            await photon(`director-${node}`);
            setNode(node, "working", "working…");
            setFlow(`director-${node}`, true);
          }, ["director", "rules"]);
        }
      } else if (ev.type === "step") {
        const node = TOOL_TO_NODE[ev.step.tool];
        if (!node) continue;
        const status = shortStatus(node, ev.step.resultSummary, ev.step.ok, ev.step.errors);
        if (node === "rules") {
          queue("rules", async () => {
            await sleep(350);
            if (ev.step.ok) {
              setNode("rules", "ok", status);
              setNode("director", "done", `done in ${ev.step.turn} turns`);
              await photon("rules-voice", "var(--af-green)", 600);
              setVoiceReached(true);
            } else {
              setNode("rules", "error", status);
              await photon("writer-rules", "var(--af-amber)", 700, true); // sent back to the writer
              setNode("writer", "working", "fixing the draft…");
            }
          });
        } else {
          queue(node, async () => {
            await sleep(300);
            setFlow(`director-${node}`, false);
            setNode(node, ev.step.ok ? "done" : "error", status);
            await photon(`${node}-writer`);
          });
        }
      } else if (ev.type === "stopped") {
        generation.current++;
        photonLayer.current?.replaceChildren();
        setFlowing(new Set());
        setHalted("stopped");
      } else if (ev.type === "done" && ev.fallback) {
        generation.current++;
        photonLayer.current?.replaceChildren();
        setFlowing(new Set());
        setHalted("fallback");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  // Voice synthesis runs in the browser after the show arrives; reflect it once the accept reaches Voice.
  useEffect(() => {
    if (!voiceReached) return;
    if (voiceStatus === "working") setNode("voice", "working", "voicing in Urdu…");
    else if (voiceStatus === "error") {
      setNode("voice", "error", "voice unavailable");
      setNode("onair", "live", "script ready");
    } else if (voiceStatus === "done") {
      setNode("voice", "done", "clips ready");
      photon("voice-onair", "var(--af-core)", 700).then(() => setNode("onair", "live", "show ready"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceReached, voiceStatus]);

  useEffect(() => () => void generation.current++, []);

  const stars = useMemo(() => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: 42 }, () => ({ x: rand() * 100, y: rand() * 100, s: rand() < 0.85 ? 1 : 2, o: 0.2 + rand() * 0.5, d: 3 + rand() * 5 }));
  }, []);

  return (
    <div className={`af-root ${halted ? "af-halted" : ""}`}>
      <div className="af-stars" aria-hidden="true">
        {stars.map((s, i) => (
          <span key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, ["--o" as string]: s.o, ["--d" as string]: `${s.d}s` }} />
        ))}
      </div>
      <svg viewBox="0 0 1200 520" className="af-svg" role="img" aria-label="Live map of the agent: tools in parallel, rules check, voice, on air">
        <defs>
          <filter id={glowId} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id={fadeId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#c4ccff" stopOpacity="0.05" />
            <stop offset=".15" stopColor="#c4ccff" stopOpacity="0.35" />
            <stop offset=".85" stopColor="#c4ccff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#c4ccff" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        <g>
          {Object.entries(PATHS).map(([id, d]) => (
            <path
              key={id}
              ref={el => void (railRefs.current[id] = el)}
              d={d}
              className={`af-rail ${lit.has(id) ? "af-lit" : ""}`}
              stroke={MAIN_PATHS.has(id) && !lit.has(id) ? `url(#${fadeId})` : undefined}
            />
          ))}
        </g>
        <g>
          {Object.entries(PATHS).map(([id, d]) => (
            <path key={id} d={d} className={`af-flow ${flowing.has(id) ? "af-on" : ""}`} />
          ))}
        </g>
        <g ref={photonLayer} />

        {(Object.keys(NODES) as NodeId[]).map(id => {
          const n = NODES[id];
          const { state, status } = nodes[id];
          const anchor = id === "brief" ? "start" : id === "onair" ? "end" : "middle";
          const tx = id === "brief" ? n.x - 6 : id === "onair" ? n.x + 6 : n.x;
          const r = id === "onair" ? 7 : 5;
          const nameY = n.place === "below" ? n.y + 32 : n.place === "above" ? n.y - (n.sub ? 40 : 22) : n.y - 30;
          const statusY = n.place === "below" ? n.y + 70 : n.place === "above" ? nameY - 24 : n.y + 26;
          return (
            <g key={id} className={`af-node ${id === "onair" ? "af-core" : ""} ${state ? `af-${state}` : ""}`}>
              <circle className="af-ring" cx={n.x} cy={n.y} r={r} />
              <circle className="af-dot" cx={n.x} cy={n.y} r={r} />
              <text className="af-label" x={tx} y={nameY} textAnchor={anchor}>{n.name}</text>
              {n.sub && <text className="af-label af-small" x={tx} y={nameY + 17} textAnchor={anchor}>{n.sub}</text>}
              <text className={`af-status ${state ? `af-${state}` : ""}`} x={tx} y={statusY} textAnchor={anchor}>{status}</text>
            </g>
          );
        })}
        {turn && (
          <text className="af-turn" x={NODES.director.x} y={NODES.director.y - 20} textAnchor="middle">
            TURN {turn}
          </text>
        )}
      </svg>
    </div>
  );
}

function blankNodes(): Record<NodeId, { state: NodeState; status: string }> {
  return Object.fromEntries((Object.keys(NODES) as NodeId[]).map(id => [id, { state: "" as NodeState, status: "" }])) as Record<
    NodeId,
    { state: NodeState; status: string }
  >;
}
