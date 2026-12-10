# LUMA

### Adaptive Learning & Cognitive Practice Platform

*Learning at every child's own pace.*

Luma is an adaptive, sensory-friendly learning and cognitive practice platform designed for neurodivergent children, including children with ADHD. It combines interactive cognitive practice games, personalized difficulty progression, child progress tracking and caregiver analytics in one application.

The platform focuses on providing a calm and supportive environment for practising attention, working memory, self-control, visual search, cognitive flexibility and problem-solving.

Repository: [github.com/khushish18/Luma](https://github.com/khushish18/Luma)

---

## Table of Contents

- [Project Overview](#project-overview)
- [The Experience](#the-experience)
- [The Eight Interactive Games](#the-eight-interactive-games)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Adaptive Difficulty Engine](#adaptive-difficulty-engine)
- [Session Data & Progress Tracking](#session-data--progress-tracking)
- [Data Storage & Persistence](#data-storage--persistence)
- [Caregiver Analytics & Reporting](#caregiver-analytics--reporting)
- [Spark Coach & AI Architecture](#spark-coach--ai-architecture)
- [Accessibility & Privacy](#accessibility--privacy)
- [Project Structure](#project-structure)
- [Installation & Quick Start](#installation--quick-start)
- [Testing & Verification](#testing--verification)
- [Current Deployment & Limitations](#current-deployment--limitations)
- [Future Development](#future-development)
- [Project Verification Summary](#project-verification-summary)

---

## Project Overview

Children have different learning preferences, practice needs and response patterns. Luma provides structured interactive activities that adjust their difficulty according to individual practice performance.

Caregivers can review completed activities, understand practice patterns and monitor progress through a dedicated dashboard.

| Focus Area       | Luma's Approach                                                 |
| :--------------- | :-------------------------------------------------------------- |
| Adaptive Learning| Individual difficulty progression for each game.                |
| Cognitive Practice| Eight interactive activities across different practice areas.  |
| Child Engagement | Practice summaries, stars, achievements and streaks.            |
| Caregiver Support| Session analytics, performance trends and PDF reports.          |
| Accessibility    | Sensory preferences and configurable interface settings.        |
| Data Persistence | Local demo storage and Firebase-backed cloud storage.           |

> **Important:** Luma is an educational practice and progress-tracking platform. It does not diagnose, detect, prevent or treat ADHD or any medical condition. Its performance metrics describe game activity, not clinical abilities.

---

## The Experience

### Child Experience

The child interface provides access to eight games, session summaries, progress history and rewards. Each activity has its own difficulty progression and uses a shared game interface for consistent controls and feedback.

### Caregiver Experience

The caregiver dashboard presents practice history and activity trends through charts, summaries and filters. Caregivers can review performance by date range or individual game and export filtered reports as PDFs.

### The Practice Journey

```text
   Select an Activity
           |
           v
     Play the Game
           |
           v
 Record Session Metrics
           |
           v
  Evaluate Performance
           |
           v
 Update Game Difficulty
           |
           v
 Save Progress & Rewards
           |
           v
Review Caregiver Insights
```

---

## The Eight Interactive Games

| Game             | Practice Area         | Activity                                                         |
| :--------------- | :-------------------- | :--------------------------------------------------------------- |
| Quick Tap        | Visual Attention      | Respond to appearing visual targets.                             |
| Go / No-Go       | Self-Control          | Respond to Go signals and withhold responses to Hold signals.    |
| Pattern Sequence | Working Memory        | Observe and reproduce visual and audio patterns.                 |
| Memory Match     | Visuospatial Memory   | Find matching pairs through card interactions.                   |
| Focus Timer      | Calm Pacing           | Practise guided breathing and periodic check-ins.                |
| Trail Tracker    | Visual Search         | Identify matching targets in a visual grid.                      |
| Rule Switch      | Cognitive Flexibility | Sort items while adapting to changing rules.                     |
| Calm Maze        | Planning & Navigation | Navigate progressively challenging mazes.                        |

---

## System Architecture

Luma uses a React-based frontend with separate modules for game execution, adaptive progression, session management, analytics and persistence.

### Application Architecture

```text
                         LUMA
                          |
             +------------+------------+
             |                         |
      Child Interface         Caregiver Interface
    - Game Selection         - Analytics Dashboard
    - Eight Games            - Progress & Reports
    - Game Engine            - Rule-Based Coach
             |                         |
             +------------+------------+
                          |
                  Application Engine
           +--------------+--------------+
           |              |              |
     Game Metrics  Adaptive Engine    Rewards
           |              |              |
           +--------------+--------------+
                          |
                  Persistence Layer
             +------------+------------+
             |                         |
       Local Storage               Firebase
                              (Auth + Firestore)
             +------------+------------+
                          |
                  User Progress Data
```

### Main Components

| Component             | Responsibility                                                     |
| :-------------------- | :----------------------------------------------------------------- |
| React Frontend        | Child and caregiver interfaces, navigation and reusable UI.        |
| Game Modules          | Game selection, shared GameShell and eight individual games.       |
| Adaptive Engine       | Calculates and maintains game-specific difficulty levels.          |
| Session Metrics       | Records accuracy, score, duration and game-specific responses.     |
| Rewards Engine        | Calculates stars, achievements and practice streaks.               |
| Firebase Services     | Authentication, session storage and user progress persistence.     |
| Analytics Engine      | Aggregates session data and prepares caregiver insights.           |
| Accessibility Context | Manages sensory and interface preferences.                         |
| Spark Coach           | Generates deterministic, rule-based practice insights.             |

---

## Technology Stack

| Layer          | Technology                     | Purpose                                       |
| :------------- | :----------------------------- | :-------------------------------------------- |
| Frontend       | React 18                       | Component-based application interface.        |
| Build Tool     | Vite 6                         | Development server and production bundling.   |
| Language       | JavaScript                     | Application and game logic.                   |
| Styling        | Tailwind CSS 3                 | Responsive interface styling.                 |
| Authentication | Firebase Authentication        | Email/password authentication.                |
| Database       | Cloud Firestore                | User profiles, sessions, progress and preferences. |
| Charts         | Chart.js, react-chartjs-2      | Caregiver analytics and progress visualization. |
| PDF Generation | jsPDF                          | Downloadable progress reports.                |
| Audio          | Web Audio API                  | Synthesized game sound effects.               |
| Camera         | Browser MediaDevices API       | Optional local camera presence check.         |
| Testing        | Vitest, jsdom                  | Unit and integration testing.                 |

---

## Adaptive Difficulty Engine

The adaptive engine maintains independent difficulty levels for each game, with levels ranging from 1 to 5.

Luma uses a moving average of up to five completed sessions from the same game to reduce the effect of a single unusually strong or weak session.

| Evaluation                                          | Difficulty Decision                |
| :-------------------------------------------------- | :--------------------------------- |
| Smoothed accuracy >= 85% and current accuracy >= 80% | Increase difficulty by one level.  |
| Smoothed accuracy below 60%                         | Decrease difficulty by one level.  |
| Other outcomes                                      | Maintain current level.            |

Difficulty remains within the supported range of 1–5. Incomplete sessions do not affect adaptive progression. Authenticated Firebase users load their saved game levels before launching an activity.

---

## Session Data & Progress Tracking

Each completed activity produces a standardized session record.

| Data Field          | Description                                               |
| :------------------ | :-------------------------------------------------------- |
| `sessionId`         | Unique session identifier.                                |
| `gameId`            | Identifier of the activity played.                        |
| `score`             | Session score.                                            |
| `accuracy`          | Percentage of correct responses.                          |
| `correctResponses`  | Number of correct responses.                              |
| `incorrectResponses`| Number of incorrect responses.                            |
| `averageReactionTime` | Average response time where applicable; otherwise `null`. |
| `duration`          | Active practice duration excluding paused intervals.      |
| `difficultyLevel`   | Game difficulty level from 1 to 5.                        |
| `startedAt` / `completedAt` | Session timestamps.                               |
| `completionStatus`  | Completed or incomplete session status.                   |

Session safeguards prevent duplicate submissions, sanitize invalid metric values and exclude incomplete sessions from rewards and adaptive progression.

Focus Timer and Calm Maze do not measure reaction time. Their records use `null` rather than an artificial zero.

---

## Data Storage & Persistence

Luma supports two operating modes.

| Mode            | Implementation                         | Behaviour                                                                 |
| :-------------- | :------------------------------------- | :------------------------------------------------------------------------ |
| Local Demo Mode | Browser `localStorage`                 | Stores isolated local profiles, preferences and session data.             |
| Firebase Mode   | Firebase Authentication + Cloud Firestore | Stores authenticated user profiles, sessions, adaptive levels and accessibility preferences. |

### Firebase Data Structure

```text
users/
  {uid}/
    sessions/
      {sessionId}
    progress/
      {gameId}
    preferences/
      accessibility
```

Authenticated data is scoped to the current user. Completed sessions are stored separately from adaptive progress and preferences.

### Offline Session Recovery

When a Firebase session write fails, Luma can queue the session in a UID-specific local outbox. The original session identifier is retained during synchronization to prevent duplicate records.

Session synchronization and adaptive-level synchronization are handled separately.

---

## Caregiver Analytics & Reporting

The caregiver dashboard transforms saved session records into summaries and activity trends.

| Dashboard Area  | Functionality                                                         |
| :-------------- | :-------------------------------------------------------------------- |
| Overview        | Session count, practice duration and accuracy.                        |
| Weekly Activity | Practice frequency and comparisons with the previous week.            |
| Game Analytics  | Game-specific performance and difficulty history.                     |
| Reaction Time   | Reaction-time trends for activities that measure response timing.     |
| Filters         | 7-day, 30-day and all-time date ranges, plus individual game selection. |
| Session History | Sortable completed session records.                                   |
| PDF Reports     | Export reports using the selected filters.                            |

Insights are generated from recorded practice data. The dashboard does not make clinical assessments or interpret performance as an ADHD diagnosis.

---

## Spark Coach & AI Architecture

Luma currently uses a Rule-Based Coach in its Firebase Spark-compatible configuration.

| Capability           | Current Implementation                                    |
| :------------------- | :-------------------------------------------------------- |
| Practice Insights    | Deterministic summaries based on saved session records.   |
| Ask Luma             | Answers supported caregiver questions using available progress data. |
| Game Recommendations | Rule-based suggestions based on practice history.         |
| Generative AI        | Optional backend prototype, not deployed.                 |

An optional Firebase Cloud Functions v2 and OpenAI integration prototype is included under `functions/`. It is not part of the active Spark-mode request flow.

Deploying this prototype requires Firebase Blaze billing and a separately configured OpenAI API key. The current application does not make OpenAI API calls in Spark mode.

---

## Accessibility & Privacy

### Sensory Accessibility

| Setting          | Purpose                                               |
| :--------------- | :---------------------------------------------------- |
| Reduced Motion   | Reduces motion and animation effects.                 |
| Calm Visuals     | Simplifies visual transitions and effects.            |
| High Contrast    | Improves interface contrast and focus visibility.     |
| Font Scaling     | Supports larger text sizes.                           |
| Sound Controls   | Enables or disables sound effects and adjusts volume. |
| Keyboard Support | Supports keyboard navigation and accessible dialog controls. |

### Camera Privacy

Camera access is optional and disabled by default. Explicit consent is required before requesting browser camera permission.

The current implementation checks local camera stream availability only. It does not include MediaPipe, face recognition, AI-based attention detection, video recording or video uploads.

Camera tracks are stopped when the camera is disabled, the account changes or the user signs out.

---

## Project Structure

```text
Luma/
├── functions/              # Undeployed Cloud Functions prototype
├── public/
│   └── images/             # Static image assets
├── src/
│   ├── components/         # Shared UI and reusable components
│   ├── context/            # Auth, accessibility, audio and sync contexts
│   ├── dashboard/          # Child and caregiver dashboards
│   ├── engine/             # Adaptive engine, metrics and application logic
│   ├── firebase/           # Firebase services and configuration
│   ├── games/              # Game shell and eight game implementations
│   ├── hooks/              # Reusable React hooks
│   └── vision/             # Camera presence and consent handling
├── tests/                  # Vitest test suites
├── .env.example
├── firebase.json
├── firestore.rules
├── package.json
└── vite.config.js
```

---

## Installation & Quick Start

### Prerequisites

| Requirement | Version                                    |
| :---------- | :----------------------------------------- |
| Node.js     | Compatible with the installed Vite version |
| npm         | Included with Node.js                      |
| Git         | Required to clone the repository           |

### 1. Clone the Repository

```bash
git clone https://github.com/khushish18/Luma.git
cd Luma
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Firebase (Optional)

Luma runs in Local Demo Mode without Firebase credentials.

To enable Firebase Authentication and Cloud Firestore:

```bash
cp .env.example .env
```

Add your Firebase Web App configuration:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Never commit `.env` files containing actual credentials or private service-account keys.

### 4. Start the Development Server

```bash
npm run dev
```

---

## Testing & Verification

The project includes automated unit and integration tests covering its core application logic.

| Verification Area | Coverage                                                  |
| :---------------- | :-------------------------------------------------------- |
| Adaptive Engine   | Difficulty progression and session history.               |
| Session Metrics   | Metric normalization, validation and pagination.          |
| Persistence       | Session storage, outbox recovery and synchronization.     |
| Rewards           | Stars, achievements and child progress.                   |
| Analytics         | Caregiver summaries, filters and calculations.            |
| PDF Reports       | Report generation and selected data scope.                |
| Firebase          | Authentication and security-related helpers.              |
| Spark Coach       | Rule-based insights and supported questions.              |
| Accessibility     | Modal focus handling and chart alternatives.              |
| Camera Privacy    | Consent and camera lifecycle safeguards.                  |
| Lazy Loading      | Loading boundaries and retry handling.                    |

Recorded automated baseline: 25 test files, 160 tests passing.

Run the test suite:

```bash
npm test
```

Generate a production build:

```bash
npm run build
```

The production build has been verified successfully.

---

## Current Deployment & Limitations

| Area                              | Current Status                                                 |
| :-------------------------------- | :------------------------------------------------------------- |
| GitHub Repository                 | Public repository; `main` branch.                              |
| Firebase Authentication           | Configured and tested.                                         |
| Cloud Firestore                   | Configured with owner-scoped security rules.                   |
| Firebase Plan                     | Spark (free tier).                                             |
| Rule-Based Coach                  | Active in Spark mode.                                          |
| Generative AI Backend             | Prototype only; not deployed.                                  |
| Camera Intelligence               | Local camera stream check only; no computer vision model.      |
| Separate Caregiver-Child Accounts | Not implemented; current views use the authenticated user's own data. |
| Hosting Deployment                | Not yet part of the verified release.                          |

The optional Cloud Functions prototype requires Blaze billing. It is intentionally left undeployed to keep the current setup on Firebase Spark.

---

## Future Development

| Area                  | Potential Direction                                                                      |
| :-------------------- | :--------------------------------------------------------------------------------------- |
| Learning Experience   | Further refinement of adaptive activities and child engagement.                          |
| Caregiver Insights    | More useful summaries and practice comparisons.                                          |
| Accessibility         | Continued testing of sensory preferences and responsive interfaces.                      |
| Account Relationships | Explicit caregiver-child linking with appropriate consent and security rules.            |
| Optional Intelligence | Evaluate privacy-conscious, locally processed computer vision only if its purpose and limitations are clearly established. |

---

## Project Verification Summary

| Metric                     | Recorded Result            |
| :------------------------- | :------------------------- |
| Interactive Games          | 8                          |
| Adaptive Difficulty Levels | 5 per game                 |
| Automated Test Files       | 25                         |
| Passing Tests              | 160                        |
| Production Build           | Successful                 |
| GitHub Commits             | 9 initial project commits  |

---

**LUMA**

*Learning at every child's own pace.*
