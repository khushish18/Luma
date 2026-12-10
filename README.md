# Luma — Adaptive Focus & Cognitive Practice Studio

**Luma** is a calm, sensory-friendly educational web application featuring **8 adaptive focus, memory, self-control, and planning games** for children alongside a data-driven **Caregiver Analytics Dashboard**, a **Rule-Based (Non-AI) Spark Coach**, and **Weekly PDF Reports**.

> **Important Positioning Disclaimer:** Luma is a supportive practice and progress-tracking tool. It does **not** diagnose, detect, prevent, or treat ADHD or any medical or clinical condition. Difficulty levels, accuracy percentages, reaction times, and optional camera presence checks reflect task pacing only and are never clinical evaluations.

---

## Problem Luma Addresses

Children practicing focus, working memory, impulse restraint, and calm planning often encounter educational games that feel either overstimulating (bright flashing visuals, harsh buzzers, punitive timers) or static (failing to adapt when a task feels too easy or too overwhelming), while caregivers lack clear, non-clinical visibility into practice consistency across activities.

Luma addresses this by pairing calm, predictable micro-activities with per-game adaptive scaling, confirmed-session rewards, offline-resilient persistence, sensory accessibility controls, and transparent caregiver analytics.

---

## Main Features

- **8 Adaptive Mini-Games** unified under a shared distraction-free `GameShell` (Start, Pause/Resume, Restart, Exit, calm feedback, keyboard + mouse/touch controls) and lazy-loaded on demand.
- **Standardized Session Telemetry** (`src/engine/metrics.js`) with pause-aware active duration, duplicate-submission prevention, incomplete-session exclusion, and `averageReactionTime: null` ("Not measured") for non-timed activities (`Focus Timer` and `Calm Maze`).
- **Per-Game Adaptive Difficulty Engine** (`src/engine/adaptiveEngine.js`) scaling Levels `1–5` independently per game using a 5-session Simple Moving Average (`SMA-5`), protected by a Firebase saved-level hydration gate (`ChildView.jsx`) so cloud levels load before games launch.
- **UID-Scoped Offline Outbox & Automatic Sync** (`src/engine/sessionOutbox.js`, `src/engine/outboxSync.js`, `src/context/OutboxSyncContext.jsx`) queuing failed Firebase session saves in isolated `luma_outbox_v1_<uid>` storage, preserving original `sessionId`s, keeping session saves separate from adaptive level syncs, coordinating tabs via `navigator.locks`, and syncing automatically across both **Child** and **Caregiver** views.
- **Child Progress & Rewards** (`src/engine/childProgress.js`, `src/engine/rewards.js`) with daily goals, stars (`1–3` per confirmed completed run), consecutive practice streaks, unlockable achievements with timestamps, star milestones, and 7-day charts (never counting unconfirmed pending outbox items).
- **Caregiver Analytics Dashboard & PDF Export** (`src/dashboard/CaregiverView.jsx`, `src/dashboard/WeeklyReportPdf.js`) featuring date-range (`7d`, `30d`, `all`) and per-game filters, 6 KPIs, previous-week comparisons (withholding `%` deltas when prior-week baseline is zero), rule-based factual insights, interactive Chart.js trends, adaptive difficulty history, sortable recent sessions table, and on-demand **Weekly PDF Export** (`jspdf`).
- **Spark-Mode Rule-Based (Non-AI) Coach** (`src/engine/sparkCoach.js`, `src/dashboard/AiCoachSection.jsx`) delivering deterministic `$0` insights for **Generate Coach Insights** and **Ask Luma** directly from saved Firestore sessions when running on Firebase Spark, while keeping an un-deployed Cloud Functions + OpenAI prototype isolated under `functions/`.
- **Accessibility & Sensory Preferences** (`src/context/AccessibilityContext.jsx`, `src/hooks/useModalFocusTrap.js`) scoped per user (`reducedMotion`, `soundEnabled`, `volume`, `visualStimulation`, `highContrast`, `fontSize`, `calmTheme`), OS `prefers-reduced-motion` support, modal focus trapping (`Tab`/`Shift+Tab`/`Escape` and focus restoration), alert semantics, and screen-reader Chart.js summaries (`role="img"`, `aria-label`, `<p className="sr-only">`).
- **Privacy-First Optional Camera Presence** (`src/vision/facePresence.js`, `src/vision/ConsentModal.jsx`) — OFF by default, explicit consent required, zero video recording/uploads/biometrics, visible **Stop Camera** control, and automatic track cleanup on disable, account switch, or sign-out.
- **Dual Persistence Modes:** Automatic **Local Demo Mode** (`localStorage` isolated per UID) and **Firebase Auth + Cloud Firestore** mode with cursor-based session pagination beyond 100 records (`src/firebase/sessions.js`) and least-privilege `firestore.rules`.

---

## The 8 Games & Their Purposes

| Game | Cognitive Domain | Gameplay & Controls | Adaptive Scaling (Levels 1–5) |
| :--- | :--- | :--- | :--- |
| **Quick Tap** | Visual Attention | Tap appearing targets before they drift away; tracks hits, misses, streak, and reaction time. | Target window, spawn interval, radius, and round count |
| **Go / No-Go** | Self-Control | Tap (or press `Spacebar`) on Forest Green **Go** signals; hold still on Coral **Hold** signals; tracks commission & omission errors. | Stimulus window, inter-stimulus interval, No-Go ratio, rounds |
| **Pattern Sequence** | Working Memory | Watch and hear Web Audio pentatonic chimes, then repeat using colored pads or keys `1–4`. | Sequence length (`3–7`), flash speed, pad count (`3–4`) |
| **Memory Match** | Visuospatial Focus | Flip nature-themed cards to reunite matching pairs; tracks matched pairs and move count. | Grid size (`2x2` to `4x4`) and initial peek duration |
| **Focus Timer** | Calm Pacing | Follow the rhythmic breathing circle (`Inhale` / `Hold` / `Exhale`) and tap periodic gentle focus check-ins (`averageReactionTime: null`). | Interval duration (`1–5 min`), breath pacing, check-in prompts |
| **Trail Tracker** | Visual Search | Scan a grid of shapes and colors to tap all matching target specimens across rounds. | Rounds, grid columns (`3–5`), target count, color distractors |
| **Rule Switch** | Cognitive Flexibility | Sort shapes/colors into trays (mouse/touch or `ArrowLeft`/`ArrowRight`/`1`/`2`) as active rules switch. | Trial count, mixed-rule switching enabled on Levels `2–5` |
| **Calm Maze** | Path Planning | Navigate a solvable grid maze using adjacent tile taps, on-screen D-pad, or `WASD`/Arrow keys, with optional Hint (`averageReactionTime: null`). | Maze rounds, grid size (`5x5` to `9x9`), obstacle ratio, hint limit |

---

## Architecture & Technology Stack

- **Frontend:** React `18`, Vite `6`, Tailwind CSS `3` (`Fredoka` & `Nunito` typography)
- **Audio Synthesis:** Native Web Audio API (`src/engine/soundSynth.js`) — soft sine/triangle tones with zero external MP3 assets or background music
- **Charts & Export:** Chart.js + `react-chartjs-2`, `jspdf` (`src/dashboard/WeeklyReportPdf.js`, dynamically imported on export)
- **Backend / Auth (Optional Cloud Mode):** Firebase `11` (`Auth` + `Cloud Firestore`, plus an un-deployed `functions/` prototype), with clean `localStorage` Demo Mode isolation
- **Testing:** Vitest (`vitest run`) + `jsdom`

```text
├── functions/            # Non-deployed Firebase Cloud Functions v2 + OpenAI Coach prototype (requires Blaze)
├── public/images/        # Hero desk illustration (optimized 880x590 active asset + preserved original)
├── src/
│   ├── components/       # Navbar, Sidebar, Button, SettingsModal, SessionSummaryModal, LazyBoundary, OutboxStatusBanner, AuthScreen, home/*
│   ├── context/          # AuthContext, AccessibilityContext, AudioContext, OutboxSyncContext
│   ├── dashboard/        # ChildView, ChildProgressPage, ChildProgressCharts, ChildRewardsPage, CaregiverView, ChartComponents, AiCoachSection, WeeklyReportPdf
│   ├── engine/           # metrics.js, adaptiveEngine.js, summary.js, rewards.js, childProgress.js, caregiverAnalytics.js, sparkCoach.js, coachClient.js, sessionOutbox.js, outboxSync.js, sessionPersistence.js, soundSynth.js
│   ├── firebase/         # config.js, auth.js, sessions.js, aiCoach.js
│   ├── games/            # GameShell, GameSelector, GamesLibrary + all 8 lazy-loaded game components
│   ├── hooks/            # useModalFocusTrap.js
│   └── vision/           # facePresence.js, ConsentModal.jsx
└── tests/                # 25 Vitest unit and jsdom integration test suites
```

---

## Adaptive Difficulty Engine

Defined in `src/engine/adaptiveEngine.js`:
- **Levels `1–5`**: Strictly clamped between `LEVEL_MIN = 1` and `LEVEL_MAX = 5` and persisted independently per `gameId`.
- **Single-Session Rule (`calculateNextLevelV1`)**: Accuracy `>= 90%` increases difficulty; `60–89%` maintains; `< 60%` steps down.
- **Smoothed Moving Average (`calculateNextLevelV2` & `evaluateAdaptiveProgression`)**:
  - Averages up to the last `4` completed sessions of the **same `gameId`** plus the newly completed session (`window` size up to `5`).
  - Increases level when `smoothedAccuracy >= 85` **and** current session accuracy `>= 80`.
  - Decreases level only when `smoothedAccuracy < 60` (avoiding level drops from a single off session).
  - Incomplete sessions never modify difficulty levels.
- **Saved-Level Hydration Gate**: Authenticated Firebase accounts wait for `loadUserGameLevels(uid)` before launching any game so saved levels (`1–5`) are applied accurately without silently defaulting to Level `1`.

---

## Session Data Model & Analytics

Every completed session is standardized by `SessionMetricsTracker` and `normalizeSessionRecord` (`src/engine/metrics.js`):
- **Core fields:** `sessionId`, `userId`, `gameId`, `gameName`, `score`, `correctResponses`, `incorrectResponses`, `accuracy`, `averageReactionTime` (`number | null`), `duration` (active seconds excluding paused intervals), `difficultyLevel` (`1–5`), `startedAt`, `completedAt`, `completionStatus` (`'completed'` | `'incomplete'`), and `gameSpecificMetrics`.
- **Integrity safeguards:**
  - `NaN`, `Infinity`, negative, and missing values are sanitized cleanly.
  - Activities without stimulus-response reaction timing (`Focus Timer`, `Calm Maze`) always store `averageReactionTime: null`, render `"Not measured"`, and are excluded from reaction-time analytics rather than treated as `0 ms`.
  - Duplicate `sessionId` submissions are ignored in both `ChildView` and `SessionService.saveSession`.
  - Incomplete runs (`completionStatus === 'incomplete'`) are rejected from storage, stars, achievements, and adaptive level updates.
  - Cloud queries use cursor-based pagination (`orderBy('timestamp', 'desc')`, `startAfter`, `DEFAULT_SESSION_PAGE_SIZE = 100`, `MAX_SESSION_FETCH_PAGES = 100`) so lifetime progress and analytics include sessions beyond 100.

---

## Spark-Mode Rule-Based Coach vs. Cloud Functions Prototype

- **Firebase Spark Mode (Active Free Tier, `$0`):**
  - OpenAI / Cloud Functions calls are disabled in browser code and no OpenAI API key is ever stored in frontend or Vite environment variables.
  - Inside **Caregiver → Luma AI Coach**, both **Generate Coach Insights** and **Ask Luma** (`src/engine/sparkCoach.js`) compute deterministic answers directly from the authenticated user's saved Firestore sessions, clearly labeled **Rule-Based (Non-AI)**.
  - Unsupported or clinical/diagnostic questions are declined honestly without inventing insights.
- **Cloud Functions Prototype (`functions/` — Not Deployed):**
  - Contains a Firebase Functions v2 callable prototype (`lumaAiCoach` in `us-central1`) with Auth verification, server-derived UID enforcement, Firestore-backed shared transactional rate limiting (`_rateLimits`), structured JSON output validation, and Firebase Secret Manager integration (`OPENAI_API_KEY`). Deploying this endpoint requires upgrading Firebase to the **Blaze** plan.

---

## Accessibility & Sensory Preferences

Managed via `AccessibilityContext`, `SettingsModal`, and `useModalFocusTrap`:
- **Gentle Sound Effects & Volume** (`soundEnabled`, `volume`) — soft synthesized Web Audio tones only (no background music track).
- **Reduced Motion** (`reducedMotion`) — initializes from OS `prefers-reduced-motion` and applies `.reduced-motion`.
- **Visual Stimulation** (`standard` vs `calm`) — applies `.calm-visuals` to simplify hover transforms and card shadows.
- **High-Contrast Mode** (`highContrast`) — applies `.high-contrast` borders, darker text/axis palettes in `ChartComponents.jsx`, and prominent `:focus-visible` outlines.
- **Font Size** (`normal`, `large`, `xl`) & **Atmosphere Accent** (`sage`, `lavender`, `sky`).
- **Keyboard & Dialog Controls:** Reusable `useModalFocusTrap` handles initial focus, `Tab`/`Shift+Tab` trapping, `Escape` closing, and trigger focus restoration across `GameShell` pause dialogs, `SettingsModal`, and `ConsentModal`; `CalmMaze` disables `Hint`, tiles, and D-pad controls when paused; `AuthScreen` exposes errors inside `role="alert"`; Chart.js canvases expose `role="img"`, `aria-label`, and `<p className="sr-only">` summaries.

---

## Webcam Privacy Behavior & Limitations

- **Off by Default:** `webcamEnabled` initializes to `false` on every load and never starts on page load, login, or game launch.
- **Explicit Consent Only:** Browser `navigator.mediaDevices.getUserMedia` is requested only after the user opens `ConsentModal`, agrees, and activates consent.
- **Visible Control & Immediate Shutdown:** When running, the navbar displays a **Camera On** indicator with an immediate **Stop Camera** button. All media tracks stop immediately when disabling, changing accounts, or signing out.
- **Graceful Fallback:** If permission is denied or no camera exists, Luma displays a friendly notice and continues working normally.
- **Current Limitation:** `src/vision/facePresence.js` performs an in-browser live `getUserMedia` track/video-dimension check only; no MediaPipe, TensorFlow.js, face recognition, video recording, cloud upload, or clinical attention detection exists.

---

## Performance Optimization Summary

Implemented in Vite + React without extra dependencies:
- **Code Splitting & Lazy Loading:** `CaregiverView` (`27.76 kB`), `AiCoachSection` (`31.58 kB`), `ChartComponents` + `ChildProgressCharts` (`196.15 kB`), `WeeklyReportPdf` + PDF dependencies (`747.33 kB` loaded only when clicking **Export PDF**), and all 8 individual games (`4.09 kB`–`8.25 kB` each) load on demand inside `LazyBoundary` with warm loading and retryable error fallbacks.
- **Bundle Size Comparison (`npm run build`):**
  - **Before:** Single main JS bundle `1,505.71 kB` (`426.73 kB` gzip) with >500 kB chunk warnings.
  - **After:** Zero >500 kB chunk warnings; initial startup JS totals `834.99 kB` (`213.64 kB` gzip) across `index` (`200.91 kB` / `51.64 kB` gzip), `vendor-react` (`143.06 kB` / `45.83 kB` gzip), and `vendor-firebase` (`491.02 kB` / `116.17 kB` gzip) — a **~44.5% raw / ~49.9% gzip reduction**.
- **Hero Asset Optimization:** `HeroSection.jsx` serves `public/images/luma-hero-desk-optimized.jpg` (`50,458 bytes`, `880x590`, ~92.4% smaller than the preserved `662,163-byte` original `public/images/luma-hero-desk.jpg`).

---

## Local Demo Mode vs. Firebase Mode

- **Local Demo Mode (Default when `.env` Firebase keys are unset):** Uses isolated per-UID `localStorage` keys (`focusnest_sessions_<uid>`, `focusnest_levels_<uid>`, `luma_prefs_<uid>`). No synthetic sample history is injected; new profiles start empty.
- **Firebase Cloud Mode (When valid `VITE_FIREBASE_*` keys are configured):** Authenticates via Firebase Auth (`browserLocalPersistence`), stores profiles (`users/{uid}`), immutable sessions (`users/{uid}/sessions/{sessionId}`), adaptive levels (`users/{uid}/progress/{gameId}`), and preferences (`users/{uid}/preferences/accessibility`) in Cloud Firestore, and isolates offline recovery inside `luma_outbox_v1_<uid>` without mixing demo and cloud records.

---

## Setup & Installation

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variable Setup (Optional for Cloud Firebase Mode)
Luma runs immediately in Local Demo Mode without `.env`. To connect your own Firebase project:
```bash
cp .env.example .env
```
Fill in your Firebase **Web App** client configuration in `.env`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Never commit `.env`, `functions/.env`, or service-account JSON private keys. `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `*service-account*.json`, `*serviceAccount*.json`, `*.pem`, `*.key`, and `.firebase/`.

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`. To inspect production code-split chunks locally:
```bash
npm run preview
```
Open `http://localhost:4173`.

### 4. Run Automated Tests & Production Build
```bash
npm test
npm run build
```
- **Verified Automated Baseline:** **25 test files, 160 tests passing** (`vitest run`) covering adaptive scaling, metrics/pagination, outbox recovery and auto-sync, child progress/rewards, caregiver analytics, PDF generation, Firebase auth/security rules helpers, Spark Coach rule-based Q&A, modal focus trapping, Chart.js screen-reader alternatives, lazy-loading error/retry boundaries, and webcam privacy guards.
- **Production Build:** `vite build` succeeds cleanly with zero chunk-size warnings (`1874` modules).

---

## Firebase Setup & Rules Deployment (Spark Compatible)

1. Enable **Email/Password** sign-in in Firebase Console -> Authentication -> Sign-in method.
2. Create a Cloud Firestore database (native mode).
3. Deploy the least-privilege owner-scoped rules in `firestore.rules` (works on Spark):
   ```bash
   firebase deploy --only firestore:rules
   ```
4. Under Authentication -> Settings -> **Authorized domains**, add your hosting domain if deploying publicly.

*(Note: Deploying `functions/index.js` requires Firebase Blaze billing and `firebase functions:secrets:set OPENAI_API_KEY`; leave `functions/` undeployed for `$0` Spark operation.)*

---

## Deployment Instructions (Vercel / Netlify)

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **SPA Fallback:** `vercel.json` is included with a rewrite from `/(.*)` to `/index.html`. For Netlify, add `public/_redirects` containing `/* /index.html 200` if needed.
- **Environment Variables:** Configure the `VITE_FIREBASE_*` keys in your hosting provider's dashboard if enabling Firebase cloud mode (or omit them to deploy in Local Demo Mode).

---

## Current Limitations & Future Improvements

- **Non-Deployed Cloud Functions Prototype:** `functions/` (`lumaAiCoach`) is included as a verified reference architecture with unit tests (`tests/aiCoach.test.js`) and is not deployed on the current Firebase Spark (`$0`) setup.
- **Live Browser QA Scope:** Core Firebase Auth, profile creation, Quick Tap session persistence, progress reload, Caregiver Analytics, and Spark `Ask Luma` rule-based behavior were verified in Chrome; remaining post-optimization items (all 7 remaining games end-to-end, live offline→online Caregiver outbox sync, live PDF download, Chart/Focus/High-Contrast visual checks, and mobile responsive inspection) have automated Vitest/`jsdom` coverage and await final live browser confirmation.
- **Caregiver Multi-Child Linking:** A single authenticated `uid` switches between Child and Caregiver views of its own data; supporting separate parent and child Firebase accounts would require an explicit caregiver-link consent document validated in `firestore.rules`.
- **Firebase SDK Initial Weight:** `vendor-firebase` (`491.02 kB` / `116.17 kB` gzip) loads upfront because `src/firebase/config.js` initializes Auth, Firestore, and `getFunctions` on boot.
- **Preserved Original Hero Asset:** `public/images/luma-hero-desk.jpg` (`662,163 bytes`) remains alongside `public/images/luma-hero-desk-optimized.jpg` (`50,458 bytes`) in `public/images/` (unused over the network at runtime).
