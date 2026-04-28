<div align="center">

# Sysopolis

**Walk the streets of distributed systems.**

A 3D city of system design knowledge, rendered live in your browser.
Every **district** is a domain. Every **building** is a chapter. Every **floor** is a concept you can step through at your own pace.

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-r170-000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/license-MIT-00E5FF)](#license)

`npm run dev` → [http://localhost:3000](http://localhost:3000)

</div>

---

## Table of contents

- [What is Sysopolis](#what-is-sysopolis)
- [Why a city](#why-a-city)
- [The six districts](#the-six-districts)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Architecture](#architecture)
- [Authoring content](#authoring-content)
- [Design system](#design-system)
- [Intro video (Remotion)](#intro-video-remotion)
- [Performance & browser support](#performance--browser-support)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Acknowledgments](#acknowledgments)
- [License](#license)

---

## What is Sysopolis

Sysopolis is an interactive **learning city** for system design. Instead of scrolling through a wall of markdown, you orbit a luminous nighttime skyline, click any building, and the camera flies in while a reading panel slides out from the right. Each chapter is broken into ordered **floors** — short, focused passages you walk top to bottom.

The codebase is two things stitched into one experience:

1. A **3D scene** built with Three.js / React Three Fiber, with procedurally lit buildings that share a color identity with their district.
2. A **typed content layer** (`content/`) where every chapter, floor, and district is just TypeScript — easy to lint, diff, and contribute to.

The HUD (`components/hud/`) layers a cyberpunk control panel on top: header, district legend, minimap, hints, intro overlay, roadmap drawer, and an "architect" credits modal.

## Why a city

Most system design resources are linear. Sysopolis treats the field as **spatial knowledge** — domains have neighbors, concepts have weight (taller building), and the reader's intuition for *where* something lives sticks long after the text has faded. Hover any building and you see its district color glow; flip a district off in the legend and watch a whole region dim. Memory is reinforced by location, not just repetition.

## The six districts

| # | District | Color | Domain |
|---|---|---|---|
| 1 | **Fundamentals Plaza** | <kbd>#00E5FF</kbd> cyan | Mental models, framing, back-of-envelope math, CAP/PACELC |
| 2 | **Scalability Heights** | <kbd>#10E5A4</kbd> emerald | Consistent hashing, unique IDs, load balancers |
| 3 | **Storage District** | <kbd>#FFB01F</kbd> amber | Key-value stores, indexing, distributed transactions |
| 4 | **Flow Control Quarter** | <kbd>#FF3DAA</kbd> magenta | Rate limiters, caching, CDNs |
| 5 | **Signals Ward** | <kbd>#A78BFA</kbd> violet | Message queues, stream processing, notifications, chat |
| 6 | **Skyline Avenue** | <kbd>#3B82F6</kbd> azure | URL shortener, web crawler, news feed, YouTube, Drive, payments |

A guided **Roadmap** (`content/roadmap.ts`) chains the districts in pedagogical order — start at Fundamentals, graduate at Skyline.

## Tech stack

- **Framework** — [Next.js 15](https://nextjs.org/) (App Router), React 19, TypeScript 5
- **3D** — [`three`](https://threejs.org/), [`@react-three/fiber`](https://r3f.docs.pmnd.rs/), [`@react-three/drei`](https://drei.pmnd.rs/)
- **Styling** — [Tailwind CSS 3.4](https://tailwindcss.com/) with a custom `night` / `neon` palette
- **Animation** — [Framer Motion](https://www.framer.com/motion/) for the HUD, custom easing for camera flights
- **State** — [Zustand](https://zustand-demo.pmnd.rs/) (`lib/store.ts`)
- **Icons** — [Lucide React](https://lucide.dev/)
- **Fonts** — Space Grotesk (headings), DM Sans (body), JetBrains Mono (UI labels) — all via `next/font/google`

## Project structure

```
.
├── app/
│   ├── globals.css         # design tokens, glass / scanline / vignette utilities
│   ├── layout.tsx          # font loading + root metadata
│   └── page.tsx            # mounts the canvas + HUD + reader + overlays
├── components/
│   ├── city/               # Three.js scene
│   │   ├── CityScene.tsx       # Canvas, lighting, fog, atmosphere
│   │   ├── Ground.tsx          # ground plane + grid
│   │   ├── Roads.tsx           # district connector roads
│   │   ├── Building.tsx        # procedurally-lit chapter buildings (windows, glow)
│   │   ├── DistrictMarker.tsx  # district name beacons
│   │   ├── Particles.tsx       # ambient drifting particles
│   │   └── CameraController.tsx# fly-to-building camera controller
│   ├── hud/                # 2D overlay UI
│   │   ├── Header.tsx          # brand + roadmap / architect CTAs + stats
│   │   ├── Legend.tsx          # district filter
│   │   ├── Minimap.tsx         # top-down navigator
│   │   ├── Hints.tsx           # bottom-right keybind cheat sheet
│   │   ├── Intro.tsx           # "Now entering" cover screen
│   │   ├── HelpModal.tsx       # how-to-explore modal
│   │   ├── Roadmap.tsx         # guided learning path drawer
│   │   ├── Developer.tsx       # architect / credits modal
│   │   └── DesktopOnly.tsx     # mobile fallback
│   └── reading/
│       ├── ChapterPanel.tsx    # right-side reading panel + floor navigator
│       └── MarkdownLite.tsx    # tiny markdown renderer for floor bodies
├── content/
│   ├── types.ts            # District, Chapter, Floor types
│   ├── districts.ts        # 6 districts (id, color, accent, world coordinates)
│   ├── roadmap.ts          # ordered learning path
│   ├── index.ts            # public re-exports
│   └── chapters/
│       ├── fundamentals.ts
│       ├── scalability.ts
│       ├── databases.ts
│       ├── caching.ts
│       ├── messaging.ts
│       ├── realworld.ts
│       └── index.ts        # flatten + slug index
├── lib/
│   ├── store.ts            # Zustand store: selection, hover, focus, filters, modals
│   └── utils.ts            # cn() = clsx + tailwind-merge
├── public/                 # static assets (e.g. author photo)
├── sysopolis-intro/        # standalone Remotion project for the intro video
├── tailwind.config.ts      # design tokens (night / neon scales, glow shadows)
├── next.config.ts          # transpiles three for ESM compat
└── tsconfig.json           # @/* path alias → repo root
```

## Getting started

### Prerequisites

- **Node.js** ≥ 18.18 (Next.js 15 requires it)
- **npm**, **pnpm**, **yarn**, or **bun** — examples use npm
- A WebGL2-capable browser (any current Chrome / Edge / Firefox / Safari)

### Install & run

```bash
git clone https://github.com/<your-fork>/sysopolis.git
cd sysopolis
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The intro overlay greets you — click **Enter the City**.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Next.js dev server with HMR |
| `npm run build` | Production build (`.next/`) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint with the Next.js preset |

### Controls

| Action | Effect |
|---|---|
| Click a building | Open the chapter, fly the camera in |
| Drag | Orbit the city |
| Scroll | Zoom in / out |
| Esc | Close the reading panel |
| Click a district in the legend | Toggle that whole region |

## Architecture

### Rendering pipeline

```
┌──────────────────────────────────────────────────────┐
│ <main> (app/page.tsx)                                │
│ ┌──────────────────────────────────────────────────┐ │
│ │ <CityScene>  ← R3F <Canvas>                      │ │
│ │   • lighting  : moonlight + hemisphere fill      │ │
│ │   • fog       : #03050f, 45 → 160                │ │
│ │   • Ground / Roads / DistrictMarkers             │ │
│ │   • {chapters.map}: <Building chapter={...} />   │ │
│ │   • <Particles />                                │ │
│ │   • <CameraController />                         │ │
│ └──────────────────────────────────────────────────┘ │
│   <vignette /> <scanlines />                         │
│   <Header /> <Legend /> <Minimap /> <Hints />        │
│   <ChapterPanel />                                   │
│   <Roadmap /> <Developer /> <HelpModal /> <Intro />  │
└──────────────────────────────────────────────────────┘
```

`CityScene` is **client-only** (`dynamic(..., { ssr: false })`) — Three.js needs `window` + WebGL.

### State (Zustand)

All cross-cutting UI state lives in `lib/store.ts`:

```ts
interface CityState {
  selectedSlug: string | null;        // open chapter
  focusSlug: string | null;           // camera target
  hoveredSlug: string | null;         // for labels / outlines
  enabledDistricts: Set<DistrictId>;  // legend filter
  introVisible: boolean;
  helpVisible: boolean;
  roadmapVisible: boolean;
  devVisible: boolean;

  select(slug): void;
  hover(slug): void;
  focus(slug): void;
  toggleDistrict(id): void;
  enterCity(): void;
  setHelp(v): void;
  setRoadmap(v): void;
  setDev(v): void;
}
```

Both the 3D scene (`Building`, `CameraController`) and 2D HUD (`Legend`, `Minimap`, `ChapterPanel`) subscribe to the same store, so a click in the canvas updates the panel and vice versa.

### Content model

Chapters are plain typed data — no MDX, no CMS:

```ts
// content/types.ts
interface Chapter {
  slug: string;
  title: string;
  subtitle: string;
  district: DistrictId;
  position: [number, number];   // (x, z) on the ground plane
  height: number;               // ~ 2..14 world units
  footprint: [number, number];  // (width, depth)
  shape: "tower" | "slab" | "pyramid" | "cluster" | "dome";
  teaser: string;               // hover one-liner
  floors: Floor[];              // ordered passages
}

interface Floor {
  id: string;
  label: string;
  body: string;   // lite markdown — bold, italic, code, fenced blocks, lists, blockquotes
}
```

The reader (`MarkdownLite.tsx`) is a deliberately minimal renderer — no plugin surface, fast, predictable.

## Authoring content

### Add a new chapter

1. **Pick a district** and open its file under `content/chapters/`, e.g. `content/chapters/scalability.ts`.
2. **Append a Chapter** to the exported array:

   ```ts
   {
     slug: "service-discovery",
     title: "Service Discovery",
     subtitle: "How services find each other in a fleet that never sits still",
     district: "scalability",
     position: [22, -10],          // pick free coords near the district center
     height: 7,
     footprint: [3, 3],
     shape: "tower",
     teaser: "Client-side vs server-side discovery, health checks, gossip.",
     floors: [
       { id: "intro",       label: "The problem",        body: "..." },
       { id: "client-side", label: "Client-side discovery", body: "..." },
       // ...
     ],
   }
   ```

3. **No registration needed** — `content/chapters/index.ts` flattens every district file and rebuilds the slug index automatically. The building appears in the city on the next reload.

### Floor body cheatsheet

`MarkdownLite` understands:

- `**bold**`, `*italic*`, `` `inline code` ``
- Fenced code blocks ```` ```ts ... ``` ````
- `- bulleted` lists
- `> blockquotes`
- `### subheads`, `#### kickers`

Keep floors short — **300–700 words** is the sweet spot. The pacing is: one whiteboard idea per floor.

### Add a new district

1. Append to `content/districts.ts` (id, name, tagline, `color`, `accent`, `center: [x, z]`).
2. Add the matching CSS variable in `app/globals.css` (`--district-<id>`).
3. Extend `DistrictId` in `content/types.ts`.
4. Create `content/chapters/<id>.ts` and import it from `content/chapters/index.ts`.
5. Optionally, add a stage to `content/roadmap.ts`.

The Tailwind `neon` palette (in `tailwind.config.ts`) is shared by HUD, scene, and reader — you can reuse the existing seven hues or add a new one.

## Design system

### Palette (excerpt)

```ts
// tailwind.config.ts
night: { 0: "#030712", 50: "#050814", 100: "#0A0E1F", 200: "#111729",
         300: "#1B2236", 400: "#2A3348", 500: "#3D4662" }
neon:  { cyan: "#00E5FF", emerald: "#10E5A4", amber: "#FFB01F",
         magenta: "#FF3DAA", violet: "#A78BFA", azure: "#3B82F6",
         rose: "#FF5577" }
```

### Typography

| Token | Font | Use |
|---|---|---|
| `font-heading` | Space Grotesk | Display, titles, stat numbers |
| `font-body`    | DM Sans       | Reader prose, descriptions |
| `font-mono`    | JetBrains Mono| Tracking-wide UI labels, hints |

Letterspacing is tight on headings (`-0.02em`) and very wide on uppercase mono labels (`0.28em` – `0.42em`) — the contrast is the look.

### Reusable utilities (`app/globals.css`)

- `.glass` / `.glass-strong` — translucent panel surfaces with `backdrop-filter: blur saturate`
- `.grid-radial` — radial cyan glow + crosshatch grid (used inside the 3D fallback)
- `.scanlines` — diagonal CRT scanlines via `repeating-linear-gradient`
- `.noise` — fractal-noise SVG overlay
- `.vignette` — corner darkening
- `.text-glow-cyan` — neon `text-shadow` recipe used on the brand
- `.prose-city` — typography for the reading panel

### Animations

Framer Motion handles HUD entrances; Three.js handles in-scene motion (camera lerp, building hover lift, particle drift). CSS animations are limited to `flicker` and `scan` for ambient HUD flair (defined in `tailwind.config.ts`).

## Intro video (Remotion)

The 18-second cinematic intro lives in `sysopolis-intro/` as a standalone Remotion project. It re-uses the exact `night` / `neon` palette, fonts, and glow recipes — so the static site and the brand video share one design language.

```bash
cd sysopolis-intro
npm install
npx remotion studio                                # preview
npx remotion render SysopolisIntro out/intro.mp4   # 1920x1080 @ 30fps
```

Five scenes: **Boot → Wordmark → Districts → Stats → CTA**, each composed on a shared backdrop (radial gradient, animated grid, scanlines, noise, vignette, drifting cyan scan beam).

## Performance & browser support

- The canvas runs at `dpr=[1, 2]` with `antialias: true` and `powerPreference: "high-performance"`.
- Shadow maps are sized at 2048² — this is the most expensive setting; lower it to 1024 for low-end laptops.
- Window patterns on each `Building` are **deterministic per slug** (seeded mulberry32) so re-renders don't shimmer.
- A separate `<DesktopOnly />` HUD greets phones — the experience is desktop-first, mouse-and-keyboard-first by design.
- WebGL2 is required. Hardware acceleration must be on.

## Roadmap

- [ ] Per-floor permalinks (`/c/<slug>#<floor>`) for shareable links
- [ ] Search palette (Cmd-K) over chapter titles, floor labels, and body text
- [ ] Bookmark / progress tracking via `localStorage`
- [ ] Mobile-friendly fallback view (read-only)
- [ ] Keyboard navigation for the reading panel
- [ ] Optional pixel-art / day-mode skin

PRs against any of these are very welcome — see below.

## Contributing

Contributions are welcome whether you're fixing a typo, expanding a chapter, or adding a whole district.

```bash
# 1. Fork + clone
git clone https://github.com/<you>/sysopolis.git
cd sysopolis
npm install

# 2. Branch
git checkout -b chapter/service-mesh

# 3. Edit content/chapters/<district>.ts (or anywhere else)
npm run dev      # iterate
npm run lint     # before pushing

# 4. PR with a short description + a screenshot if it's visual
```

**Style guide for chapters**

- Write for an engineer who understands HTTP, databases, and concurrency — but has never run anything in production.
- Open every floor with the *idea*, not the *vocabulary*. Vocabulary comes after the idea has landed.
- Prefer concrete numbers (QPS, GB, latency in ms) over hand-waving.
- One whiteboard concept per floor.
- Cite tradeoffs, never just a winner.

## Acknowledgments

- The "code-as-city" metaphor is inspired by **[git-city](https://github.com/saracampos/git-city)** and the long lineage of software-visualization projects (CodeCity, Gource).
- Concept reading owes a lot to *Designing Data-Intensive Applications* (Kleppmann), *System Design Interview* (Alex Xu), and Jepsen.
- HUD inspiration: in-cockpit displays, *Ghost in the Shell*, and the Tron Legacy UI book.

## License

[MIT](./LICENSE) — use it, fork it, teach with it. Attribution is appreciated but not required.

---

<div align="center">

**Crafted by [Atharv Shukla](https://github.com/atharvshukla)** · Walk the streets. Learn the systems.

</div>
