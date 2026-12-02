# Prompt: animated agent-flow widget

Paste the prompt below into a coding assistant to build this widget for any tool-calling agent.
Replace the parts in `{curly braces}` with your own agent's details.

- `index.html` in this folder is the original standalone prototype, a scripted run of the Awaaz.fm agent.
- The live React version is `src/components/AgentFlowGraph.tsx`. It is driven by the agent's NDJSON stream.

---

## The prompt

Build a reusable **agent-flow widget**: an animated diagram that shows one AI agent working toward a single goal. The agent calls several tools in parallel, merges their results, gets checked by a validator that can send work back, and finishes with an output. The look is a calm night sky with thin glowing paths and moving light. It should feel polished and quiet, not busy.

### What to show

My agent: **{agent name, e.g. "Program Director"}**. Its goal: **{goal, e.g. "produce the next FM radio show"}**.

Nodes, left to right:
1. **Trigger**: what starts the run (`{e.g. "Generate show · pressed by the producer"}`).
2. **Agent**: the agent itself (`{name · model}`). A small "TURN n" tag sits above it.
3. **Tools**: run in parallel, stacked vertically in the middle: `{tool 1 · source}`, `{tool 2 · source}`, `{tool 3}`, `{tool 4}`. Each sits on its own curved path that fans out from the agent and curves back in to the join node.
4. **Join / work node**: where results come together (`{e.g. "Writes Urdu script · same agent"}`).
5. **Validator**: `{e.g. "Rules check · validator"}`. It can accept or reject.
6. **Output stages** in a straight line: `{e.g. "Voice"}` and then the **goal node** `{e.g. "On air"}`. The goal node is slightly larger and glows when reached.

Be honest about the architecture. If it is one agent with tools, label it that way ("same agent", "validator"). Do not label tools as "agents".

### Visual language

- **Background**: deep indigo gradient (`#12163a` → `#080a18`) with two soft radial "nebula" glows (violet near the agent, blue top-right). Add about 40–90 tiny twinkling stars from a seeded random generator, so the layout is the same every render.
- **Rails**: SVG paths with stroke `rgba(196,204,255,.14)` at 1.2px. Once a light has travelled a rail, it brightens to `.42`. Straight main-line rails use a horizontal gradient that fades at both ends.
- **Tool paths**: cubic Béziers from the agent to each tool node, and from each tool to the join node. Use control points at 50% of the horizontal distance so they fan out smoothly.
- **Photon**: a 3.4px dot with a soft glow filter (`feGaussianBlur` std 4, merged with the source). A 70px trail follows it, drawn with `stroke-dasharray`/`stroke-dashoffset` on a copy of the path and fading as it travels. Move it with `getPointAtLength` and an ease-out curve (fast start, soft landing). Typical durations are 600–900ms.
- **Colors by meaning**:
  - cyan `#5fd4ff`: tool calls and work in progress;
  - amber `#ffb547`: rejected or sent back;
  - green `#4ee3a0`: accepted;
  - warm orange `#ff8a4c`: the trigger and the goal.
- **Working state**: the node fills dark cyan, and a ring pings outward (scale 1 → 3.2 while fading, 1.1s, repeating). Dashes flow along that tool's incoming rail (`stroke-dasharray: 18 90`, animated `stroke-dashoffset`).
- **Node states**: idle, working, done (pale lavender fill), error (amber), ok (green), and live (goal: orange fill, glow and slow ping).
- **Text**:
  - node names in Inter 600, 14px;
  - subtitles in Inter 500, 12px, muted `#8f95b8`;
  - live status lines in monospace 12px, colored by state (for example "22°C · clear sky", "rejected · 2 issues", "accepted · 300s").

### Layout rules (avoid overlapping text)

- Use an SVG `viewBox` of about 1200×520 with `width:100%`, and keep the main line at y=260.
- Tool nodes sit at x≈540, spread over y≈60–460.
- Labels for neighbouring nodes on the main line **alternate above and below the line**: trigger above, agent below, join below, validator above, output below, goal above. Otherwise status lines collide.
- For labels above the line, the order is status, then name, then subtitle (nearest the dot). For labels below, it is name, subtitle, then status.
- Keep status text short (about 26 characters at most). Write a `shortStatus()` that turns long tool summaries into short glanceable lines.
- Below 640px wide, hide all SVG text. The map stays as a picture, and a step-by-step list underneath carries the details.

### Behavior

The widget must work in two modes:

1. **Scripted demo** (standalone HTML): play a realistic run in a loop, with Replay, 2× speed and Loop controls, a log panel with timestamps, and real timings from an actual run in the right-hand column.
2. **Live** (component): driven by a stream of agent events:

```ts
type FlowEvent =
  | { type: "thinking"; turn: number }                  // the model is reasoning (turn 1 = planning)
  | { type: "tool_start"; turn: number; tool: string }   // a tool call began
  | { type: "step"; step: { tool: string; ok: boolean; turn: number; resultSummary: string; errors?: string[] } } // a tool finished
  | { type: "done"; fallback?: boolean }
  | { type: "stopped" };                                 // the user cancelled
```

Map tool names to nodes with a `{tool name → node}` table, including the validator tool.

Choreography:

- **Turn 1 `thinking`**: a photon goes from trigger to agent, and the agent starts working.
- **`tool_start`** for a tool: a photon goes from agent to tool, the tool starts working, and dashes flow along its rail.
- **`step`** for a tool:
  - keep the working state at least 300ms so instant tools still read as work;
  - set the node to done or error with its short status;
  - send a photon from the tool to the join node.
- **`thinking` with turn > 1**: once every pending tool photon has arrived, the join node starts working ("writing…", or "rewriting…" after a rejection).
- **`tool_start` for the validator**: the join node shows "draft n", a photon goes from join to validator, and the validator starts checking.
- **Validator `step`**:
  - rejected: the validator turns amber and an **amber photon runs backward** along the same rail to the join node ("fixing the draft…");
  - accepted: the validator turns green and a green photon goes to the next stage.
- **Output stages** can be driven by state that arrives outside the stream (for example voice synthesis status `idle | working | done | error`). When done, an orange photon reaches the goal node, which goes live.
- **`stopped`, or `done` with `fallback`**: cancel animations in progress, remove photons, and dim and desaturate the whole map.

Implementation notes:

- Events arrive in bursts. Fast tools finish within milliseconds of starting. Queue animation work **per node** as promise chains, so a node's "done" always plays after its "started" photon arrives. Steps that join results wait on all the tool chains.
- Keep a `generation` counter. Every new run, stop or unmount increments it, and any animation frame from an older generation removes its elements and stops.
- Draw photons imperatively into their own `<g>` layer. Keep node state in React state (or plain DOM in the standalone version).
- Accessibility:
  - give the SVG `role="img"` and a short `aria-label`;
  - the step list carries the full text;
  - with `prefers-reduced-motion`, skip photons, pings, flowing dashes and twinkles, and show states immediately.

### Deliverables

1. `AgentFlowGraph` component with props `{ runKey, events, voiceStatus }` (or your own output-stage status). `runKey` changes per run and resets the map.
2. Scoped CSS (prefix the classes, for example `af-`).
3. A standalone `index.html` demo with the same look and a scripted run.
