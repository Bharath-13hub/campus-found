# Architecture & Data Model — CampusFound

## 1. System Architecture

CampusFound uses a **three-tier security-first architecture**:

1. **Responsive Web Client (`public/`)**
   - Semantic HTML5 + modular CSS3 design system + vanilla ES6+ JavaScript SPA (`hash` router).
   - Uses Firebase Web SDK (`public/js/firebaseClient.js`) for client-side authentication and direct Storage uploads when Firebase is configured, or interacts with the backend's Demo Mode session endpoints when running locally without credentials.
   - Never contains any Gemini API keys or service account secrets.

2. **Node.js / Express Security & AI Gateway (`server/`)**
   - Verifies Firebase ID tokens on protected API routes using `firebase-admin` (`server/middleware/auth.js`).
   - Validates all user inputs and file uploads (`server/middleware/validate.js`) before writing to Firestore.
   - Enforces role-based authorization (`student` vs `admin`) and strips private ownership identifiers/claimant contact details via `sanitizeReportForViewer()`.
   - Executes all **Gemini API** calls (`server/services/geminiService.js`) strictly on the server, scoping chatbot context to only the records the requesting user is allowed to view.
   - Runs the **Smart Matching Engine** (`server/services/matchingService.js`) combining category, text/attribute overlap, configurable campus building/alias proximity, and configurable date-window scoring.

3. **Firebase Data & Storage Layer (`firebase/`)**
   - **Firebase Authentication:** Identity management for students and administrators.
   - **Cloud Firestore:** Primary application database governed by `firebase/firestore.rules`.
   - **Firebase Storage:** Stores uploaded item photos under `reports/{userId}/{fileName}` governed by `firebase/storage.rules` (5 MB max, `image/jpeg|png|webp|gif` only).

---

## 2. Data Model

### `users/{uid}`
- `uid` (string)
- `email` (string)
- `displayName` (string)
- `department` (string)
- `studentYear` (string)
- `role` (`"student"` | `"admin"`) — self-registration enforces `"student"`; escalation blocked in Firestore rules and API.
- `notifyInApp` (boolean), `notifyEmail` (boolean)
- `createdAt`, `updatedAt` (ISO timestamps)

### `reports/{reportId}` *(Public/Campus-Visible Fields Only)*
- `id`, `type` (`"lost"` | `"found"`), `ownerId`, `ownerName`
- `title`, `category`, `description`, `color`, `brand`, `distinctiveFeatures`
- `incidentDate` (`YYYY-MM-DD`)
- `locationId`, `locationText`, `locationDetail`
- `imageUrl` (Firebase Storage URL or validated preview)
- `status` (`reported` | `possible_match` | `claim_submitted` | `verification_pending` | `ready_for_return` | `recovered` | `archived`)
- `aiSuggestedAttributes` (nullable object marking `suggestedByAi` and `userReviewed`)
- `isDemo` (boolean), `createdAt`, `updatedAt`

### `reportPrivate/{reportId}` *(Owner & Admin Only)*
- `reportId`, `ownerId`
- `verificationPrompt` (question shown to signed-in claimants during claim modal)
- `privateIdentifier` (expected verification answer / hidden serial — **never** returned to public or claimants)
- `handoffPreference` (preferred safe campus return location)

### `images/{imageId}`
- `id`, `uploadedBy`, `storagePath`, `mimeType`, `sizeBytes`, `url`, `createdAt`

### `matchSuggestions/{matchId}`
- `id`, `lostReportId`, `foundReportId`, `participantIds` (array of owner UIDs)
- `score` (0–100), `confidenceLabel` (`"High"` | `"Medium"` | `"Low"`)
- `explanation` (human-readable summary)
- `factors` (array of `{ name, points, max, detail }`)
- `status` (`"suggested"`), `createdAt`

### `claims/{claimId}` *(Strictly Private)*
- `id`, `reportId`, `reportOwnerId`, `matchedLostReportId`, `claimantId`, `claimantName`
- `ownershipProof`, `distinctiveDetail`, `preferredContact`
- `status` (`claim_submitted` | `verification_pending` | `ready_for_return` | `rejected` | `recovered`)
- `reviewerNote`, `reviewedBy`, `createdAt`, `updatedAt`

### `recoveries/{recoveryId}`
- `id`, `reportId`, `claimId`, `participantIds`
- `currentState` (`reported` → `possible_match` → `claim_submitted` → `verification_pending` → `ready_for_return` → `recovered`)
- `handoffLocation`
- `history` (array of `{ state, timestamp, actor, note }`)

### `notifications/{notificationId}`
- `id`, `userId`, `type` (`match_alert` | `claim_update` | `recovery_update`), `title`, `message`, `relatedReportId`, `read`, `createdAt`

### `auditEvents/{eventId}`
- `id`, `actorId`, `actorName`, `action`, `targetType`, `targetId`, `summary`, `timestamp`

### `campusLocations/{locId}`
- `id`, `name`, `zone`, `aliases` (array of equivalent names), `nearby` (array of adjacent `locId`s)
