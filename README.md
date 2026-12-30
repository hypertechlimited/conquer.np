# Ballot of the Peaks

A 3D real-time civic strategy game set across a Himalayan diorama of Nepal's 7 federal provinces. Command campaign squads, fortify linked trench lines, manage supply convoys across river bridges and mountain passes, debate rival rallies, enact policies, and play solo, in campaign missions, or in real-time multiplayer rooms.

## Key Features
- **3D Himalayan Diorama (`Three.js`)**: Slope-blended PBR terrain, procedural normal/roughness maps, swaying prayer flags, alpine grass tufts, suspension bridges, day-night lighting, and dynamic storms (monsoon, heatwave, blizzard, flash flood).
- **Frontline Tactical Systems**:
  - **Linked Trenches & Tier 1–3 Bunkers**: Nearby Sandbag Foxholes auto-link into fortified duckboard trenches; upgrade Foxholes and Watchposts from Tier 1 to Tier 3.
  - **Directional Fire Arcs & Suppressive Volleys**: Garrisoned units inside linked trench networks project a 120° fire arc (+32% morale punch) and fire automatic suppressive volleys when 2+ allies share a network.
  - **Watchpost Recon Cones**: Rotating radar cones spot and tag rival squads across the bright map.
  - **Supply Convoys, Escorts & Choke Points**: Automated trucks carry supplies from depots to provinces; assign combat escorts, fortify bridges for a +25% express speed boost, and track routes and choke points via the minimap `Routes` overlay.
- **Play Anywhere (Desktop, Touch & GitHub Pages)**: Relative asset builds, vendor chunk splitting, SVG favicon, error boundary, WebGL fallback, touch pan / pinch-zoom / tap-order mode, and graceful static-host multiplayer support.
- **Multiplayer & AI**: Server-authoritative WebSocket rooms (`server.ts`) with strict command validation, custom flags, coalitions, referendums, and 4 AI difficulty tiers.

## Development

```bash
npm install
npm run dev
```

## Verification & Production Build

```bash
# Type check
npm run lint

# Full-stack build (client + Node.js WebSocket server)
npm run build
npm start

# Static client-only build (GitHub Pages)
npm run build:pages
```

## GitHub Pages Deployment

The included workflow (`.github/workflows/deploy-pages.yml`) runs automatically on pushes to `main` (and via manual dispatch):
1. In your GitHub repository, go to **Settings → Pages → Source** and choose **GitHub Actions**.
2. Push to `main`. The workflow type-checks the project, builds `dist/` with relative `./` asset paths, writes `.nojekyll`, and deploys to GitHub Pages.
3. Skirmish vs AI, the 3-Mission Campaign, custom flags, and Trophy Room work immediately on GitHub Pages with local browser storage.

### Optional Online Multiplayer on GitHub Pages
GitHub Pages serves static files only and cannot run `server.ts`. To enable live online rooms:
- Deploy `server.ts` on a Node.js host with WebSocket support (e.g. Cloud Run, Render, Fly.io, Railway).
- Either set the repository variable `VITE_MP_SERVER_URL` (e.g. `wss://your-server.example.com/ws`) under **Settings → Secrets and variables → Actions → Variables**, or enter the server URL directly inside the **Multiplayer** tab's **Connect Custom Server** panel.

## Controls
- **Desktop**: **WASD / Arrow Keys** Pan · **Q / E** Rotate · **Scroll** Zoom · **Left-Click / Drag** Select · **Right-Click** Move, gather, build, debate, or escort
- **Touch / Mobile**: **1-finger drag** Pan · **Pinch** Zoom · **Tap** Select (or issue contextual orders when **Order Mode** is active)
- **Hotkeys**: **1–9** Build structures · **M** Sentiment/Logistics heatmap · **C** Diplomacy · **T** Policy Tree · **V** Camera mode · **P** Pause · **G** Field Manual · **H** Hide dock
