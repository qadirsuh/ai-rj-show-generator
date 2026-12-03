# Awaaz.fm آواز

**Pakistan's first AI-run FM show generator, in natural Urdu.**

Pick a station, a city and an RJ voice, press **Generate show**, and an AI program director plans a short FM show block on its own. It checks the live weather and local news, picks songs that follow rotation rules, schedules the sponsors booked for that time slot, writes the RJ's talk in everyday Pakistani FM Urdu, and has its work checked against the station's rules. Then the show plays with an Urdu AI voice.

- **Live app:** https://awaaz-fm-698872030486.asia-south1.run.app
- **Agent map demo:** https://awaaz-fm-698872030486.asia-south1.run.app/agent-flow/

Built for the DevFest Pakistan 2026 Buildathon ("Agents of Change").

---

## Why

Pakistani FM stations plan every hour by hand. A producer picks songs that didn't just play, fits in the ad spots sold for that time slot, keeps competing brands apart and writes what the RJ will say. Outside prime time, many smaller stations just loop music.

AI radio tools exist, but they're built for English and the US market. Ask a general chatbot for Urdu radio talk and you get bookish Urdu, Latin letters mixed into the script and grammar that doesn't match the host's gender. Awaaz.fm is built for Urdu stations from the start.

## How the agent works

There is **one agent**, the **Program Director**, running on Gemini with tool calling. It decides which tools to call, reads what they return, and keeps going until its rundown passes the station's rules (up to 12 turns). Independent tools run in parallel.

```mermaid
flowchart LR
    P[Producer presses<br/>Generate show] --> PD((Program Director<br/>Gemini))
    PD --> W[get_weather<br/>live weather]
    PD --> N[get_local_news<br/>Google Search grounding]
    PD --> S[search_song_library<br/>rotation status]
    PD --> B[get_sponsor_bookings<br/>spots left, dayparts]
    W & N & S & B --> D[Writes Urdu script]
    D --> R{submit_rundown<br/>rules check}
    R -- rejected: list of errors --> PD
    R -- accepted --> F[(Firestore<br/>rotation + aired spots)]
    F --> V[Urdu voice<br/>ElevenLabs / Uplift]
    V --> A[On air]
```

**The rules check** (`validateRundown` in `agent/tools.ts`) rejects a draft when, for example:

- a segment is too short or too long, or the whole block misses its target length
- a song aired in the previous block (rotation), or a song or ad doesn't exist
- a sponsor has no spots left today, or isn't booked for this daypart
- two competing sponsors are in the same break
- the Urdu script contains Latin letters or digits
- the script uses the wrong gendered grammar for the host (for example, "سناؤں گا" for a female RJ)

The agent reads the errors, fixes the draft and submits again. The app shows each step live on an animated map that pops up when you press Generate, and you can stop a run at any time.

**Voice.** After the script is approved, a Gemini pass adds Urdu diacritics (aerab) where a word could be misread. A pronunciation list then fixes famous song titles and singer names (Afreen Afreen, Rahat Fateh Ali Khan, Momina Mustehsan and others), and ElevenLabs or Uplift AI reads the script aloud.

## Built on Google Cloud

| Piece | What it does |
|---|---|
| **Gemini via Vertex AI** | The Program Director agent, local news through Google Search grounding, and the Urdu diacritics pass |
| **Cloud Run** | Hosts the app: Express backend and React frontend in one container (`asia-south1`) |
| **Cloud Firestore** | Station state (song rotation, sponsor bookings, spots aired today) and every generated show |
| **Cloud Build + Artifact Registry** | Builds the container from the `Dockerfile` |
| **Secret Manager** | API keys; nothing is baked into the image |

## Tech stack

React 19, Tailwind CSS v4, Vite, Express, TypeScript, `@google/genai`, `@google-cloud/firestore`, ElevenLabs (eleven_v4) and Uplift AI for Urdu speech, Open-Meteo for weather.

## Run it locally

```bash
npm install
cp .env.example .env    # add GEMINI_API_KEY and ELEVENLABS_API_KEY (UPLIFT_API_KEY optional)
npm run dev             # http://localhost:3000
```

Without `FIRESTORE_PROJECT_ID` the app keeps station state in memory, so it runs without any Google Cloud setup. Set `GEMINI_BACKEND=vertex` to call Gemini through Vertex AI with your gcloud credentials instead of an API key.

Other commands: `npm run build`, `npm start` (production server), `npm run lint` (type check).

## Deploy to Cloud Run

```bash
GEMINI_BACKEND=vertex GEMINI_KEY_VAR=GEMINI_API_KEY ./cloudrun/deploy.sh
```

The script stores the keys from `.env` in Secret Manager, gives the Cloud Run service account access to the secrets, Firestore and Vertex AI, and deploys with `gcloud run deploy --source .`.

## Project layout

```
agent/
  programDirector.ts   the agent loop: Gemini tool calling, parallel tools, retries, stop support
  tools.ts             weather, news, song library, sponsor bookings, rules check
  store.ts             Firestore persistence (falls back to memory)
  tts.ts               aerab pass, pronunciation fixes, ElevenLabs and Uplift
server.ts              Express API: streams agent events (NDJSON), TTS proxy, saved shows
src/
  App.tsx              state, generate and stop, playback
  components/          producer form, live agent map + popup, timeline player, teleprompter
public/agent-flow/     standalone agent-map demo page
cloudrun/deploy.sh     one-command Cloud Run deploy
```

## Notes

- The songs and ad jingles are well-known Pakistani tracks used only as placeholders to show what a real station's library sounds like. A station would plug in its own licensed music and booked ads.
- It's one agent with tools, not a multi-agent system. The animated map shows the tool calls it really makes.
