# AstroGrip — The Solar System in Your Hands

**[Launch AstroGrip](https://astrogrip.onrender.com)** · [Source code](https://github.com/maadhavaelangovan/AstroGrip) · [v0.1.0 release](https://github.com/maadhavaelangovan/AstroGrip/releases/tag/v0.1.0)

The public demo is hosted on Render’s free tier. After inactivity, the first visit may take 50 seconds or longer while the service starts.

An interactive 3D solar system explorer powered by computer vision and generative AI. Explore celestial bodies with natural hand gestures or traditional mouse and keyboard controls, discover astronomy facts, and ask questions through an integrated AI guide.

![AstroGrip hand tracking and solar system](docs/screenshots/hand-tracking.png)

## Features

- **Interactive 3D solar system:** Procedural planets, moons, orbital paths, asteroid belt and optional Pluto display.
- **Real-time hand tracking:** Webcam-based landmark detection using MediaPipe, with gesture recognition and One Euro Filter smoothing.
- **Hands-free navigation:** Rotate, zoom, pan, select planets and adjust simulation speed with hand gestures.
- **Mouse and keyboard controls:** Explore without granting camera access.
- **Educational exploration:** Planet information panels, adjustable simulation speed and two visual scale modes.
- **AI astronomy guide:** Ask questions about selected celestial bodies using Gemini 3.5 Flash Lite.
- **Built-in fallback:** Rule-based astronomy facts remain available when AI requests fail or the API key is absent.
- **Camera privacy:** Disable the webcam to release its media stream and stop hand tracking.
- **Responsive interface:** Compact mobile settings and scrollable planet information panels.

## Screenshots

### Solar system overview

![Solar system overview](docs/screenshots/overview.png)

### Planet exploration

![Planet exploration and educational facts](docs/screenshots/planet-exploration.png)

### AI astronomy guide

![Gemini astronomy guide](docs/screenshots/ai-guide.png)

### Mobile layout

<img src="docs/screenshots/mobile.png" alt="AstroGrip mobile layout" width="320" />

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Tailwind CSS, Lucide React |
| 3D graphics | Three.js |
| Computer vision | MediaPipe Tasks Vision, Hand Landmarker |
| Gesture processing | Landmark-based recognition, One Euro Filter |
| Backend | Node.js, Express, tsx |
| Generative AI | Google Gemini API (`@google/genai`) |
| Build tooling | Vite, npm |
| API protection | express-rate-limit, server-side input validation |

## Architecture

```mermaid
flowchart LR
    Camera[Webcam] --> Tracker[MediaPipe Hand Tracker]
    Tracker --> Gesture[Gesture Recognition and Smoothing]
    Gesture --> Scene[Three.js Scene and Camera]
    Input[Mouse and Keyboard] --> Scene
    UI[React Interface] --> Scene
    UI --> Guide[AI Guide]
    Guide --> API[Express API]
    API --> Gemini[Gemini API]
    Guide --> Offline[Built-in Astronomy Facts]
```

Hand tracking and 3D rendering run in the browser. The Express backend handles Gemini requests, keeping the API key out of the frontend. The AI endpoint receives the selected celestial body's name, the question and textual astronomy context, rather than webcam frames.

## Controls

### Hand gestures

| Gesture | Action |
| --- | --- |
| Open palm | Rotate view; hold to exit a focused view |
| Pinch | Zoom in or out |
| Two-hand spread | Zoom and roll |
| Fist | Grab and pan |
| Point | Select a celestial body using dwell or pinch-click |
| Thumbs up / down | Increase / decrease simulation speed |
| Peace sign | Reset view |

### Mouse and keyboard

| Input | Action |
| --- | --- |
| Left mouse drag | Rotate |
| Right mouse drag / Shift + drag | Pan |
| Scroll wheel | Zoom |
| Click celestial body | Select |
| Space | Play / pause |
| R | Reset view |
| O / L | Toggle orbits / labels |
| + / - | Change simulation speed |
| 0–8 | Focus celestial body by index |
| Esc | Return to overview |
| D | Toggle debug overlay |

## Getting started

### Requirements

- Node.js 22.12 or newer (the development environment was tested using Node.js 26.13.1).
- npm and a modern WebGL-capable browser.
- Optional webcam for hand gestures and optional Gemini API key for live AI answers.
- Internet connectivity to load external MediaPipe model/runtime assets and access Gemini.

### Installation

Clone or download this repository, open the AstroGrip directory in a terminal, and install dependencies:

```bash
npm ci
```

### Optional Gemini configuration

Create a `.env` file in the project root using `.env.example` as a template. Obtain an API key from [Google AI Studio](https://aistudio.google.com/apikey).

```dotenv
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=3000
```

Never commit `.env` or expose your API key. Gemini model availability, quotas and pricing depend on the API account. Without a key, the built-in astronomy guide remains available.

### Development

```bash
npm run dev
```

Open `http://localhost:3000` (or the configured port).

### Production

```bash
npm run build
npm start
```

The Express server serves the compiled frontend and API endpoints in production mode. Hosted camera access requires HTTPS. Localhost is also supported by modern browsers.

On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution is restricted.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server with Vite middleware |
| `npm run lint` | TypeScript checking without emitting files |
| `npm run build` | Build frontend for production |
| `npm start` | Start production Express server |
| `npm run preview` | Preview frontend build only; use `npm start` for the full API-enabled application |
| `npm run clean` | Remove generated build output |

## Project structure

```text
AstroGrip/
├── docs/screenshots/   # Project screenshots
├── src/
│   ├── components/     # React UI components
│   ├── config/         # Astronomy data and application settings
│   ├── engine/         # Rendering, camera, gestures, tracking and AI guide
│   ├── App.tsx         # Application coordination
│   ├── index.css       # Global and responsive styles
│   └── main.tsx        # React entry point
├── .env.example        # Environment configuration template
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
├── server.ts           # Express backend and Gemini integration
├── tsconfig.json
└── vite.config.ts
```

## Engineering improvements

After the initial Google AI Studio prototype, the project was refined through iterative code review, dependency fixes and local testing.

- Resolved incompatible Vite and esbuild dependencies and removed redundant AI Studio metadata.
- Introduced dynamic loading of MediaPipe to separate the vision runtime from the main bundle.
- Added server-side input validation, generic public error responses and a per-IP limit of 5 AI endpoint requests per minute.
- Made the Gemini model configurable and added one explicit retry for HTTP 503 responses, counting each attempt against the application quota.
- Improved fallback messages and verified recovery after a simulated network failure.
- Added a production startup command, camera stream cleanup and responsive mobile controls.

### Build optimisation

| Measurement | Before lazy loading | After lazy loading |
| --- | ---: | ---: |
| Main minified JS bundle | 968.52 kB | 834.83 kB |
| Main gzip bundle | 267.27 kB | 227.91 kB |

MediaPipe was separated into a 134.42 kB minified chunk, reducing the main bundle by approximately **13.8%** at that stage. This is a bundle-size comparison, not a measured reduction in page-load time or total transferred JavaScript. Subsequent UI changes slightly increased the main bundle size.

## Live deployment and API protection

The public demo runs on Render in Singapore using a Node.js/Express web service with HTTPS. The Gemini key is stored as a server-side environment variable, not in the repository.

| Application safeguard | Limit |
| --- | --- |
| Per-IP AI endpoint requests | 5 per minute |
| Global Gemini attempts | 10 per rolling minute |
| Global Gemini attempts | 400 per rolling 24 hours |
| Attempts per question | 2 (one retry on HTTP 503) |
| Maximum output tokens per attempt | 512 |

These are in-memory, per-process safeguards. Restarts and free-tier spin-downs reset the counters; they do not guarantee provider quota or spending limits. Gemini quota errors and service failures trigger built-in answers.

## Testing and limitations

Local checks have included TypeScript compilation, production builds, webcam and gesture controls, camera toggling, live Gemini requests, invalid API requests, rate limiting, simulated network failures and responsive layout inspection using Chrome's iPhone 16 emulation.

- The remaining large-bundle warning is non-blocking for this graphics-intensive application.
- Actual mobile hardware and advanced touchscreen gestures have not been comprehensively tested. A retry during HTTP 503 was observed locally, but global quota enforcement and deployed proxy/IP handling have not been comprehensively tested.
- Hand tracking depends on lighting, camera quality, browser support and device performance.
- Planet sizes and distances are simplified for education. Orbits are shown as circles; the visualization is not a precision orbital simulator.
- Astronomy facts, especially moon counts, can become outdated. AI-generated answers may contain inaccuracies.
- Built-in answers are limited to predefined facts; the entire application is not guaranteed to work offline from a cold start.
- Public AI availability depends on shared provider quotas and service availability. Application counters are not a billing safeguard; keep billing disabled if avoiding API charges.

## Acknowledgements

AstroGrip was initially generated with assistance from [Google AI Studio](https://aistudio.google.com/). Subsequent refinement, debugging, testing and documentation were carried out through an AI-assisted development workflow, with local manual verification of the application. The project is not presented as entirely hand-written code.

Built using [Three.js](https://threejs.org/), [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), [React](https://react.dev/), [Vite](https://vite.dev/), [Express](https://expressjs.com/) and the [Gemini API](https://ai.google.dev/gemini-api/docs).

## License

This project is licensed under the [MIT License](LICENSE). Third-party libraries and assets remain subject to their respective licenses.
