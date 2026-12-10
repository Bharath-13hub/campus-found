# CampusFound — AI-Powered Campus Lost & Found Platform

CampusFound is a responsive, privacy-first web application built for college students and campus safety administrators to report lost and found belongings, review explainable AI match suggestions, verify ownership through private claims, and track item recoveries end to end.

---

## Features Overview

### Core & Student Workflows
- **Student Registration & Authentication:** Firebase Authentication integration (`public/js/firebaseClient.js`) plus an isolated **Demo Mode** for local testing without external credentials.
- **Lost & Found Reporting:** Semantic HTML5 forms for lost and found belongings with title, category, description, incident date, campus building/area, optional photo, and hidden verification questions.
- **Image Upload & Validation:** Client and server MIME-type (`JPEG`, `PNG`, `WebP`, `GIF`) and file-size validation (`MAX_UPLOAD_SIZE_MB`, default `5 MB`) integrated with Firebase Storage (`firebase/storage.rules`).
- **Search & Browse Dashboard:** Filter by keyword, report type (`lost` / `found`), category, campus building, and recovery status.
- **In-App Notification Center:** Instant alerts for new AI match suggestions and claim/recovery updates, with optional webhook/email/push configuration points.

### Explainable AI Features (Server-Side Gemini API)
- **AI Photo Attribute Recognition (`POST /api/ai/analyze-image`):** Uses Gemini multimodal analysis on the server to suggest item type, category, color, brand, and distinctive features. Output is explicitly presented as an **editable suggestion** for the student to review.
- **Smart AI Matching Engine (`server/services/matchingService.js`):** Compares opposite-type reports across:
  1. **Category & Type** (0–25 pts)
  2. **Description, Color, Brand & Features** (0–35 pts)
  3. **Smart Campus Location Matching** (0–25 pts) — resolves building aliases (e.g., *Memorial Library* ↔ *Main Library*) and nearby buildings/zones (`server/config/campusLocations.js`).
  4. **Smart Date Window Matching** (0–15 pts) — configurable via `MATCH_DATE_WINDOW_DAYS` (default `14` days), flagging dates outside the window or impossible timelines.
- **Confidence Scores & Factor Breakdowns:** Displays 0–100% match scores (`High` / `Medium` / `Low`) with transparent factor progress bars and never auto-approves claims or marks items recovered.
- **Access-Scoped AI Chatbot (`POST /api/ai/chat`):** `CampusGuide AI` helps students search reports and navigate the platform using **only** information the current user is permitted to access.

### Security, Privacy & Administration
- **Owner Verification & Private Claims:** Private verification identifiers (`reportPrivate`) and claimant ownership answers/contact details (`claims`) are excluded from public report listings.
- **Role-Based Access Control:** Enforced both in Express middleware (`server/middleware/auth.js`) and Firebase security rules (`firebase/firestore.rules`, `firebase/storage.rules`).
- **Recovery Lifecycle Tracking:** Visual 6-stage progress tracker (`reported` → `possible_match` → `claim_submitted` → `verification_pending` → `ready_for_return` → `recovered`) with full history.
- **Administrator Console (`#/admin`):** Report moderation (edit, archive, delete), claim verification queue, configurable campus locations, audit log, and zero-PII aggregate analytics.

---

## Project Structure

```text
├── .env.example                 # Environment variable template (placeholders only)
├── package.json                 # Node.js dependencies and scripts
├── docs/
│   └── ARCHITECTURE.md          # Detailed system architecture & Firestore data model
├── firebase/
│   ├── firestore.rules          # Role-based Firestore security rules
│   ├── firestore.indexes.json   # Composite Firestore query indexes
│   └── storage.rules            # Firebase Storage upload type/size & ownership rules
├── server/
│   ├── index.js                 # Express server, security headers, rate limiting, SPA serving
│   ├── config/
│   │   ├── env.js               # Environment validation & feature detection
│   │   ├── firebaseAdmin.js     # Firebase Admin SDK initialization
│   │   └── campusLocations.js   # Configurable campus buildings, aliases, and proximity logic
│   ├── middleware/
│   │   ├── auth.js              # Firebase ID token verification & demo session tokens
│   │   └── validate.js          # Server-side payload & upload validation
│   ├── services/
│   │   ├── dataStore.js         # Unified Firestore / isolated Demo Mode repository
│   │   ├── geminiService.js     # Server-side Gemini API integration + safe fallback
│   │   ├── matchingService.js   # Smart matching engine (text, location, date, category)
│   │   └── notificationService.js # In-app notifications & optional webhook dispatch
│   └── routes/
│       ├── config.js            # Public safe client configuration
│       ├── auth.js              # Registration, login, profile endpoints
│       ├── reports.js           # Reports CRUD, search, image upload
│       ├── matches.js           # Match suggestions retrieval & recomputation
│       ├── claims.js            # Private claims, verification workflow, recovery timelines
│       ├── notifications.js     # Notification center endpoints
│       ├── ai.js                # Protected AI photo analysis & scoped chatbot
│       └── admin.js             # Admin-only moderation, analytics, locations, audit log
└── public/
    ├── index.html               # Semantic HTML5 application shell
    ├── styles/                  # CSS3 design tokens, responsive layout, component styles
    └── js/                      # Modular frontend API client, Firebase client, router & views
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 18+** and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Create `.env` Configuration
```bash
cp .env.example .env
```
By default (`DEMO_MODE=true` without Firebase credentials), the server runs in **isolated Demo Mode** with sample campus data and demo student/admin personas so you can test every workflow immediately.

### 3. Start the Server
```bash
npm start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Configuring Production Integrations

### A. Configuring Firebase (Auth, Firestore, Storage)
1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** (Email/Password provider), **Cloud Firestore**, and **Firebase Storage**.
3. Deploy the security rules and indexes from `firebase/`:
   - Copy `firebase/firestore.rules` into Firestore Rules (or run `firebase deploy --only firestore:rules,firestore:indexes,storage`).
   - Copy `firebase/storage.rules` into Storage Rules.
4. Generate a **Service Account Private Key** in Project Settings → Service Accounts and configure either:
   - `FIREBASE_SERVICE_ACCOUNT_PATH=./secrets/firebase-service-account.json`, **or**
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in `.env`, plus `FIREBASE_STORAGE_BUCKET`.
5. Add your Firebase Web App config (`FIREBASE_WEB_API_KEY`, `FIREBASE_WEB_AUTH_DOMAIN`, `FIREBASE_WEB_PROJECT_ID`, `FIREBASE_WEB_STORAGE_BUCKET`, `FIREBASE_WEB_MESSAGING_SENDER_ID`, `FIREBASE_WEB_APP_ID`) to `.env`.
6. Set `DEMO_MODE=false` in `.env` for production.
7. To grant an administrator role in Firebase, set custom user claim `{ "role": "admin" }` via Firebase Admin SDK or update that user's document `role: "admin"` in the `users` collection via the Firebase Console.

### B. Configuring Gemini API (Server-Side Only)
1. Obtain a Gemini API key from [Google AI Studio](https://aistudio.google.com/).
2. Add it to `.env` (never place it in `public/`):
   ```env
   GEMINI_API_KEY=your_real_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   ```
3. Restart the Node.js server. Both **AI Photo Recognition** (`POST /api/ai/analyze-image`) and **CampusGuide AI Chatbot** (`POST /api/ai/chat`) will automatically use the Gemini API on the server.
   - When `GEMINI_API_KEY` is not configured, the app honestly reports that live Gemini AI is unconfigured and provides a local rule-based search fallback for the chatbot.

### C. Optional Notification Hooks
In-app notifications work out of the box. To forward match/claim alerts to an external email relay or push service, configure `NOTIFICATION_WEBHOOK_URL` (or SMTP/FCM settings) in `.env`.
