# Security Summary

## Reviewed Files

- `server.ts`
- `firestore.rules`
- `src/lib/firebase.ts`
- `src/context/HandoContext.tsx`
- `src/utils/voiceEngine.ts`
- `src/utils/speech.ts`
- `src/utils/fuzzyMatch.ts`
- `src/utils/profanityFilter.ts`
- `src/utils/i18n.ts`
- `src/components/screens/LoginScreen.tsx`
- `src/components/screens/SignUpScreen.tsx`
- `src/components/screens/TermsScreen.tsx`
- `src/components/screens/ListeningScreen.tsx`
- `src/components/screens/NewCustomerScreen.tsx`
- `src/components/screens/ConfirmScreen.tsx`
- `src/components/screens/LookupScreen.tsx`
- `src/components/ErrorBoundary.tsx`
- `src/components/PhoneFrame.tsx`

## Issues Resolved

| Area | Remediation Implemented | Status |
| :--- | :--- | :--- |
| Unauthenticated Voice API | Added Firebase ID token signature & claim verification (`requireFirebaseAuth`) plus per-user sliding-window rate limiting (`45 req/min`) on `/api/voice/transcribe`, `/api/voice/parse`, and `/api/voice/tts`. | Fixed |
| Unverified Mobile OTP Auth Bypass | Removed the client-side `localStorage` any-number/any-OTP bypass in `HandoContext`, `LoginScreen`, and `SignUpScreen`; enforced verified Google Sign-In and added a "Mobile login is coming soon" notice with "Terms and Services". | Fixed |
| Cross-Tab Session Broadcast / Reload | Switched Firebase Auth persistence in `src/lib/firebase.ts` from `indexedDBLocalPersistence` to `browserSessionPersistence` and added `activeUidRef` tracking in `HandoContext` so signing in inside one browser tab never reloads or hijacks another user's open session. | Fixed |
| Firestore Rules Hardening | Restricted `isVerifiedUser()` to require `email_verified == true`, enforced `voiceLanguages.hasOnly(...)` allowlists, validated `timeline[0]` string lengths, and tightened `list` rules on `customers`, `items`, and `staff` to check `resource.data.ownerId == request.auth.uid`. Deployed via Firebase integration. | Fixed |
| Prompt Injection & Input Bounds | Wrapped user transcripts in explicit `<<<...>>>` data delimiters, restricted `field` and `voiceLanguages` against strict server allowlists, validated base64 audio payloads, and bounded numeric repair charges (`Number.isFinite`, `0..1000000`). | Fixed |
| Profanity & Abusive Content Filtering | Added whole-word & Indic-script profanity filtering (`profanityFilter.ts` client-side and `filterProfanityServer` in `server.ts`) across voice transcripts, extracted fields, TTS read-back, and manual inputs across English, Hindi/Hinglish, and Tamil/Tanglish. | Fixed |
| Error Information Disclosure | Sanitized `ErrorBoundary` UI messages so raw Firestore paths and token/auth state are logged only to `console.error` and never displayed on screen; mapped server API errors to generic messages. | Fixed |
| HTTP Security Headers & Link Clamping | Added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, disabled `x-powered-by`, and clamped `tel:` link digits to 15 chars in `PhoneFrame`. | Fixed |

## Safeguards Verified

| Safeguard | Verification Scope | Result |
| :--- | :--- | :--- |
| TypeScript & Production Bundle | `npm run lint` (`tsc --noEmit`) and `vite build` | Passed |
| Firestore Security Rules | `npx eslint firestore.rules` and rules deployment | Passed |
| Unauthenticated API Rejection | Live `PORT=3099 NODE_ENV=production node server.ts` probe | HTTP `401` on all `/api/voice/*` routes |
| Multilingual Voice Column Split | `tsx` test harness across English, Hindi, Hinglish, Tamil, Tanglish | Passed |
| Profanity Masking & Safe Words | `tsx` test harness across EN/HI/TA slurs vs normal counter terms | Passed |

## PoC Verification

### 1. Unauthenticated Voice Endpoint Access Blocked
- **Test**: Started the production Express server (`PORT=3099 NODE_ENV=production node server.ts`) and sent unauthenticated `POST` requests to `/api/voice/parse`, `/api/voice/transcribe`, and `/api/voice/tts`.
- **Observed**: All three endpoints returned HTTP `401` (`{"error":"Sign in with Google to use cloud voice services."}`), while `GET /api/health` returned HTTP `200`.

### 2. Cross-Tab User Isolation (No Reload for Other Users)
- **Test**: Inspected `src/lib/firebase.ts` and `src/context/HandoContext.tsx`.
- **Observed**: Auth uses `browserSessionPersistence` so credentials are scoped to `sessionStorage` per browser tab, and `onAuthStateChanged` checks `activeUidRef.current === user.uid` before updating workspace state, preventing token refreshes or another tab's login from resetting or reloading the current user's counter.

### 3. Empty Counter Backfill & Starter Records per User
- **Test**: Verified `ensureCleanShopWorkspace` and `writeStarterRecordsForShop` in `src/context/HandoContext.tsx` against `firestore.rules`.
- **Observed**: Both newly created Google accounts and existing unseeded accounts (`seeded !== true` with empty `items` and `customers`) automatically commit `SEED_CUSTOMERS` first (satisfying the `exists(.../customers/$(incoming().customerId))` rule) followed by `SEED_ITEMS` and `staff`, preventing the "NO ITEMS YET" empty state on `ASK` and main counter screens.

### 4. Multilingual Voice Column Separation & Profanity Filtering
- **Test**: Executed `tsx` verification against `parseReceiveUtterance`, `parseNewCustomerUtterance`, `parseStatusUpdateUtterance`, and `filterProfanity`.
- **Observed**:
  - `"Ramesh Kumar mixer grinder motor not starting today 6 pm"` (no commas) separated cleanly into `customerName: "Ramesh Kumar"`, `product: "Mixer Grinder"`, `reason: "Motor not starting"`, `updateBy: "Today, 6:00 PM"`.
  - `"सुनीता देवी का आयरन बॉक्स गरम नहीं हो रहा आज शाम 5 बजे"` and `"கார்த்திக் சீலிங் ஃபேன் வேகம் குறைவு இன்று மாலை 7 மணி"` parsed cleanly into all 4 fields.
  - `"Sunita Devi 98450 11223 near bus stand"` separated into `name: "Sunita Devi"`, `phone: "9845011223"`, `area: "Near bus stand"`.
  - Profanity across English, Hindi, and Tamil was masked while counter terms (`Ramesh Kumar thermostat glass battery class`) remained untouched.
