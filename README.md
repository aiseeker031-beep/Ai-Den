# AGENT HQ — 3D Interactive AI Workforce

AGENT HQ is a production-quality 3D AI Agent Workforce Dashboard and multi-agent orchestration platform built with Next.js (App Router + TypeScript), Three.js, Zustand, Tailwind CSS, Motion, Zod, and the OpenAI SDK configured for Coarena AI.

## Key Capabilities

- **3D Interactive AI Office (`Three.js`)**: Open-plan architectural operations center with 10 glass-walled individual studios, sliding glass doors, dual monitors displaying role-specific graphics, ergonomic swivel chairs, central holographic Task Board, collaboration hub, studio PBR reflections (`RoomEnvironment`), and smooth camera controls (`Overview`, `Top-Down`, `Follow Agent`, `Follow Task`, `Cinematic`, `Focus Office`, `Reset`), plus a responsive **2D Floorplan** fallback.
- **Articulated 3D Characters & Event-Driven Choreography**: Multi-part procedural humanoid rigs with distinct outfits, hairstyles, and accessories. Orchestration events drive physical actions: standing up, sliding chairs back, picking up glowing digital folders, walking through open glass doors along corridors, handing off documents, acknowledging receipt, celebrating completion, and displaying blocked/error states.
- **Coarena AI Model Integration (Server-Side Only)**: Centralized OpenAI SDK client pointed at `https://coarena.ai/api/v1`, dynamic `/models` discovery with free-model detection, automatic preference for `deepseek-v4-1-flash-1017` when free/available, global & per-agent overrides, concurrency limit (default `2`), rate-limit backoff, provider `request_id` capture, and server-side thumbs-up / thumbs-down submission to `POST /v1/feedback`.
- **Multi-Agent Orchestration Engine**: Independent DAG task planner and executor supporting sequential & parallel stages, focused context passing, Zod output validation, pause/resume/cancel, step retry, step reassignment, failure simulation, and 3D choreography replay of recorded runs.
- **Sandboxed Workspace Tools & Approval Gate**: Confines all file operations strictly inside `WORKSPACE_ROOT` with traversal (`..`) and symlink escape protection, line-by-line diff previews with explicit human Approve/Reject before mutating disk, and strictly whitelisted checks (`npm run lint`, `npm run test`, `npm run build` executed without shell interpolation).
- **Local-First Server Persistence**: Atomic JSON store (`./data/agent-hq-store.json`) preserving projects, tasks, plans, agents, artifacts, messages, approvals, feedback, and events across browser refreshes and server restarts.

## Environment Variables

Copy `.env.example` to `.env.local` (never commit secrets):

```env
COARENA_API_KEY=your_coarena_api_key
COARENA_BASE_URL=https://coarena.ai/api/v1
COARENA_DEFAULT_MODEL=deepseek-v4-1-flash-1017
WORKSPACE_ROOT=./workspace
AGENT_HQ_DATA_DIR=./data
AGENT_HQ_MAX_CONCURRENCY=2
APP_URL=http://localhost:3000
```

> `COARENA_API_KEY` is read strictly on the server inside Next.js API routes and server modules; it is never exposed to browser bundles, `localStorage`, or client requests.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Running Tests

```bash
# Unit tests (Vitest + Node test runner)
npm run test

# Type check & lint
npm run lint

# Production build
npm run build
```
