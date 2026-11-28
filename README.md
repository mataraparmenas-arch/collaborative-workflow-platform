# Flow — collaborative workflow platform

A Figma × n8n × Miro style workflow builder: infinite canvas, real version history,
comments, sharing/permissions, import & export, and simulated live collaboration.
Built with **React 18 + TypeScript + Vite + Tailwind CSS + Zustand**.

![canvas](https://img.shields.io/badge/canvas-pan%20%C2%B7%20zoom%20%C2%B7%20drag-4F46E5) ![versions](https://img.shields.io/badge/versioning-snapshot%20history-22C55E)

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
npm run typecheck  # tsc --noEmit
npx tsx scripts/smoke.tsx   # headless smoke test of every core flow (45 assertions)
```

Everything is persisted to `localStorage` under `flow-platform:state:v1` and auto-saved
~400 ms after the last change ("Saved • 2s ago" in the canvas header). Use the
avatar menu → **Reset demo data** to restore the seeded workspace.

## What's implemented

### 1. Dashboard
* Grid of workflow cards with canvas preview, owner, member avatars, version count, open comments.
* Search (title / description / owner), filters **All · My workflows · Shared with me · Starred**, sorting.
* **New workflow** (blank or from template), **Import JSON** (button or drag-and-drop anywhere on the page).
* Card menu: Duplicate, Rename, Export…, Delete (with inline confirm, owner-only).
* Template gallery with previews for **Salesforce to Marketing Cloud**, **Customer Onboarding**, **Invoice Approval**.
* **View as** identity switcher (top right) to test Owner / Editor / Viewer permissions instantly.

### 2. Canvas
* Pan: drag empty canvas, wheel / trackpad, `Space`+drag, hand tool (`H`). Zoom: `- 100% +`, `⌘`/`Ctrl`+wheel, `+ / -`, `0` to fit.
* Drag nodes (pointer capture), double-click a node to rename inline, inspector side panel for label / step type / connected apps.
* Add steps from the palette (Start, API, Email, Salesforce, Marketing Cloud, Customer, Elwin, Condition), drag them onto the canvas, or drop from the `+` handle under any node (auto-connects).
* Connect by dragging from a node's right handle onto another node; edge labels editable; click an edge to select it and remove it.
* `Del` deletes the selection, `⌘/Ctrl+D` duplicates, `⌘Z` / `⌘⇧Z` undo/redo, `N` opens the palette.
* Live cursors (Albert + Sarah) glide between real nodes every 3 s, anchored in world space.
* Minimap, zoom HUD, selection toolbar, keyboard-shortcut panel.

### 3. Versioning (core)
* `versions[] = { id, number, author, date, message, snapshot: { nodes, edges } }`.
* **Save version** asks *"What changed?"* and stamps Version 5, 6, … (blocked when there is nothing to save).
* Version dropdown switches instantly to any snapshot; historical versions open **read-only** with
  *"Viewing Version 2 · read-only — Go to current version →"*.
* **Restore** appends a new version containing that snapshot and makes it current (nothing is lost).
* Bottom **"N versions"** timeline with dots (current = green), hover previews, click to jump.
* Right-hand version detail card: icon, `Version 4 (Current)`, `Submitted by John Smith on 15. april 2021`,
  `New in this version:` + the change message, diff chips (`+2 nodes, −1 edge`) and the list of added/removed steps.
* Diff engine (`lib/versioning.ts`) powers per-version deltas, the compare mode (From → To) in the history panel,
  and the "unsaved draft" delta.

### 4. Sharing & collaboration
* Share modal: copyable link (`…/share/abc123` pattern), invite by email with **Editor / Viewer** roles,
  role changes, removal, and a permissions legend. Owner-only actions are disabled for others.
* Presence avatars, `Live` toggle for cursors, **Simulate collaborator** toggle: Albert adds nodes / replies to comments,
  with toasts like *"Albert added Email node"*.
* Comments panel: open/resolved tabs, thread on any node, replies, resolve/reopen, delete (author or owner).
* Activity feed grouped by day (versions, restores, comments, edits, shares, imports).
* Permissions enforced in the store *and* the UI: viewers cannot add/move/delete nodes, save versions,
  rename, share or delete — but can still comment.

### 5. Duplication, import/export
* Duplicate → `Copy of …` with remapped node/edge ids, versions and comments carried over.
* Export:
  * **JSON** — full fidelity (versions, snapshots, comments, authors) via the deterministic SVG→JSON serializer.
  * **PNG** — 2× canvas snapshot rendered from a standalone SVG (no html2canvas dependency).
  * **PDF** — A4 summary with title, meta, diagram, version history and recent activity (jsPDF, lazy-loaded).
* Import validates and sanitises JSON (own format or `{ title, nodes, edges }`), remaps ids, rebuilds versions and comments,
  and opens the imported workflow.

### 6. Persistence & state
* Zustand store (`src/store/workflowStore.ts`) is the single source of truth; a subscriber persists
  workflows + users to `localStorage` (debounced) and exposes `saveStatus` / `lastSavedAt`.
* Deep links via the URL hash (`#/w/<workflowId>`) so a refresh reopens the same flow.

## Project structure

```
src/
  App.tsx                     route shell (dashboard ⇄ workflow) + hash deep links
  types/workflow.ts           domain types (Workflow, Version, Snapshot, CommentThread, …)
  store/workflowStore.ts      Zustand store: CRUD, versions, comments, sharing, persistence
  components/
    Dashboard.tsx  WorkflowCard.tsx  WorkflowPreview.tsx
    Canvas.tsx  Node.tsx  PresenceCursors.tsx  MiniMap.tsx
    VersionStack.tsx  VersionPanel.tsx  VersionSwitcher.tsx  VersionDetailCard.tsx  SaveVersionModal.tsx
    ShareModal.tsx  CommentsPanel.tsx  ActivityFeed.tsx  NodeInspector.tsx  ExportModal.tsx
    WorkflowView.tsx  AppHeader.tsx  ui/{Avatar,Modal,Menu,Toaster,Bits}.tsx
  lib/
    versioning.ts             createVersion / restoreVersion / diffVersions / deltas
    exportImport.ts           JSON serialize+parse, PNG, PDF, CSV helpers
    renderSvg.ts              deterministic SVG renderer + SVG→PNG rasteriser
    graph.ts                  geometry (anchors, bezier edges, bounds, collision-free placement)
    permissions.ts  hooks.ts  time.ts  id.ts  catalog.ts  useSimulation.ts
  data/
    templates.ts              three starter templates
    seed.ts / users.ts        seeded workspace (4 workflows, 4 versions, comments, activity)
scripts/smoke.tsx             jsdom smoke test (state + rendered DOM assertions)
```

## Notes

* The app is a client-only demo: "collaborators" are simulated, everything persists per browser.
* Export downloads use Blob URLs; no network calls are made at runtime (fonts are bundled).
