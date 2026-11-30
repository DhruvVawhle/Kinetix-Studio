# Kinetix Studio

An interactive 3D custom sneaker studio built with **React**, **Three.js**, **TypeScript**, **Tailwind CSS**, and **Express**. Design footwear in real time across four architectural silhouettes, twelve customizable PBR material zones, dual studio lighting environments, and live search-grounded colorway inspiration.

## Features

- **Four Procedural 3D Silhouettes**
  - **Low-Top Court** — Heritage cupsole with perforated vamp and court lace dubrae
  - **High-Top Heritage** — Extended ankle shaft, lockdown wrap strap, and 8-eyelet lacing
  - **Aero Runner** — Sculpted wedge midsole, heel stabilizer clip, and protective toe bumper
  - **Vulcanized Skate** — Wrapped foxing tape, textured toe bumper, and twin skate bars
- **12 Customizable Panel Zones & 6 PBR Finishes**
  - Click any panel directly on the 3D sneaker or select from the dock (`Toe Box`, `Mudguard`, `Quarter`, `Side Emblem`, `Eyestay`, `Tongue`, `Laces`, `Eyelets & Aglets`, `Collar Lining`, `Heel Counter`, `Midsole`, `Outsole`).
  - Switch between **Tumbled Leather**, **Brushed Suede**, **Ripstop Mesh**, **Patent Gloss**, **Vulcanized Rubber**, and **Anodized Metal**, each backed by procedurally generated normal maps.
- **Advanced Color Palette Studio**
  - 2D HSV spectrum pad, 360° hue slider, direct HEX input & HSL readout, curated colorway collections, live tonal ramps, computed color harmonies, recent colors, and one-click cross-panel color matching.
- **Studio Stage & Lighting Controls**
  - **Stage Backdrop Toggle**: Switch between the brushed **Concrete Loft** (plinth, floor, perimeter ribs, fog) and a minimal **Solid Studio** infinity backdrop.
  - **HDRI Environment Reflections**: Toggle IBL reflections and swap between **Concrete Loft** softboxes and high-contrast **Showroom** strip lighting.
  - **Real-Time Grounding & Inspection**: `THREE.ShadowMaterial` shadow catcher, 5 smooth-damped camera presets (`3/4 Hero`, `Profile`, `Top-Down`, `Heel Detail`, `Toe Box`), live turntable showcase (`0.5×`, `1.0×`, `1.8×`), and continuous exploded-layer separation (`0–100%`).
- **Search-Grounded Colorway Generation**
  - Query real-world aesthetic or cultural references from the **Colorways** tab via `/api/inspire-colorway` powered by the `@google/genai` SDK with Google Search grounding.
- **Persistence & Studio Exports**
  - Save and reload builds locally in browser storage, copy shareable URL-encoded build links (`?build=...`), and download PNG renders (`kinetix-studio-<colorway>.png`).
- **Mobile & Tablet Responsive**
  - Adaptive camera FOV framing on portrait screens, pinch-to-zoom orbit controls, safe-area inset support, and scroll-bounded studio panels.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **3D Engine**: Three.js (`WebGLRenderer`, `MeshPhysicalMaterial`, `PMREMGenerator`, `ShadowMaterial`, `OrbitControls`, `RectAreaLight`)
- **Backend**: Node.js (v22+), Express, `@google/genai`

## Getting Started

### Prerequisites

- **Node.js 22+** (supports native TypeScript execution for `server.ts` in production)
- **npm** (or Bun)
- Optional: A Gemini API key if you want to use the live Google Search palette generator

### Installation

```bash
git clone <your-repo-url>
cd <repo-folder>
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure any required keys:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | For AI palette search | Server-side Gemini API key used by `POST /api/inspire-colorway` |
| `PORT` | No | Server port (defaults to `3000`) |

> Note: All other studio features (3D silhouettes, materials, color studio, saved builds, share URLs, and PNG exports) work without an API key.

### Development

Start the full-stack Express + Vite development server on port `3000`:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build & Run

```bash
npm run build
NODE_ENV=production npm start
```

### Type Check

```bash
npm run lint
```

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Studio server health check (`{ ok: true, status: "ready" }`) |
| `POST` | `/api/inspire-colorway` | Generates a 12-panel colorway grounded in Google Search (`{ query, silhouette }`) |

## Project Structure

```text
├── index.html                  # Document shell, metadata, and Kinetix Studio SVG favicon
├── server.ts                   # Express server, Vite dev middleware, static host, and Gemini API route
├── vite.config.ts              # Vite 8 build and Rolldown chunk-splitting configuration
└── src/
    ├── App.tsx                 # Main studio state, keyboard shortcuts, snapshots, and layout
    ├── components/
    │   ├── BottomDock.tsx      # Responsive Customize / Colorways / Stage dock
    │   ├── AdvancedColorStudio.tsx # HSV picker, collections, tonal ramp, and harmonies
    │   └── BuildsDrawer.tsx    # Local build manager and share-link drawer
    ├── three/
    │   ├── studioScene.ts      # Scene rig, HDRI targets, lighting, shadow catchers, and orbit controls
    │   ├── sneakerGeometry.ts  # Parametric procedural geometry for all 4 sneaker silhouettes
    │   ├── materialFactory.ts  # PBR physical material configuration and highlight decay
    │   └── proceduralTextures.ts # Canvas height/normal maps, concrete textures, and tongue label
    ├── types/
    │   └── sneaker.ts          # Panel definitions, material specs, presets, and swatches
    └── utils/
        └── persistence.ts      # LocalStorage persistence and URL base64 build serialization
```

## Keyboard Shortcuts

- **`H`** — Collapse or expand the bottom control dock
- **`Esc`** — Close the Saved Builds drawer
