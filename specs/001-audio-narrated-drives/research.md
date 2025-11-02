# Research: Audio-Narrated Driving Experience

**Feature**: 001-audio-narrated-drives
**Phase**: Phase 0 - Research
**Date**: 2025-11-01

## Overview

This document captures technology decisions, best practices, and research findings for implementing the audio-narrated driving experience MVP. Since the technical stack was pre-defined in the initial requirements, this research focuses on validating those choices and documenting implementation patterns.

## Technology Decisions

### 1. SvelteKit (Frontend + Backend Framework)

**Decision**: Use SvelteKit (latest) with JavaScript (no TypeScript)

**Rationale**:
- **Full-stack monorepo**: SvelteKit's server routes eliminate need for separate backend repository
- **File-based routing**: Intuitive structure for pages and API endpoints
- **SSR + CSR flexibility**: Can optimize for mobile performance with appropriate rendering strategy
- **Built-in Vite**: Fast HMR and optimized production builds
- **TypeScript opt-out**: Reduces complexity for MVP, faster iteration

**Alternatives Considered**:
- Next.js: More ecosystem maturity but heavier bundle size, React overhead
- Remix: Strong routing but newer ecosystem, steeper learning curve
- Separate SPA + Express API: Added complexity, deployment overhead

**Best Practices**:
- Use `+page.svelte` for client-rendered pages (home, drive screen)
- Use `+server.js` for API endpoints with proper HTTP methods
- Use `$lib/` for shared utilities (geo, trigger engine)
- Leverage SvelteKit stores for ephemeral state (Drive Pack)
- Use `load` functions for data hydration when needed

**Resources**:
- [SvelteKit Documentation](https://kit.svelte.dev/docs)
- [SvelteKit Server Routes](https://kit.svelte.dev/docs/routing#server)

---

### 2. Google Maps Platform (Mapping + Routing)

**Decision**: Google Maps JavaScript API (frontend) + Directions API (backend)

**Rationale**:
- **Comprehensive coverage**: Reliable routing for US/Canada requirement
- **DirectionsRenderer**: Built-in polyline rendering saves implementation time
- **Mature mobile support**: Well-tested on Android Chrome, iOS Safari
- **Geocoding included**: Place name → coordinates conversion built-in

**Alternatives Considered**:
- Mapbox: Good mapping but Directions API less mature than Google
- OpenStreetMap/Leaflet: Free but routing quality inconsistent, especially in North America
- Apple MapKit JS: iOS-only bias, less Android support

**Best Practices**:
- Load Maps API asynchronously in `<svelte:head>` with callback
- Use `DirectionsService` on backend to avoid exposing API key in frontend
- Return encoded polyline to frontend, decode client-side for memory efficiency
- Use `google.maps.geometry.spherical` for distance calculations
- Set `drivingOptions` for time-based routing

**Key Considerations**:
- API key restrictions: Restrict by HTTP referrer (frontend) and IP (backend)
- Quota management: Directions API has daily limits, monitor usage
- Polyline encoding: Use precision level 5 (Google's default)

**Resources**:
- [Directions API Documentation](https://developers.google.com/maps/documentation/directions)
- [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript)

---

### 3. OpenAI API (Narration Text Generation)

**Decision**: OpenAI `chat.completions` or `responses` endpoint for generating 15-25 second narration scripts

**Rationale**:
- **Natural language quality**: Superior conversational tone for "knowledgeable passenger" persona
- **Context understanding**: Can incorporate location type, nearby features, historical data
- **Tone control**: System prompts can enforce "informative companion" style
- **Fast generation**: Typical completion <2s for short-form content

**Alternatives Considered**:
- Claude API: High quality but slower for high-volume requests
- Gemini: Good quality but less prompt engineering documentation
- Template-based generation: Too rigid, lacks natural variation

**Best Practices**:
- Use system prompt to define tone, length, and constraints
- User prompt includes: location name, type (city/POI/landmark), context data
- Set `max_tokens` to enforce length (approximately 60-80 tokens for 15-25s speech)
- Use `temperature` 0.7-0.9 for natural variation without hallucination
- Include guardrails: "factual only, no promotional language, present tense"

**Example Prompt Pattern**:
```
System: You are a knowledgeable passenger providing brief, factual narration about places during a road trip. Keep narrations 15-25 seconds when spoken aloud. Use present tense, friendly but informative tone. No promotional language or calls to action.

User: We're entering Kenmore, WA. It's a lakeside city at the north end of Lake Washington, incorporated in 1998. The area has been a working waterfront. We'll follow the shoreline toward Lake Forest Park.
```

**Resources**:
- [OpenAI API Reference](https://platform.openai.com/docs/api-reference/chat)
- [Prompt Engineering Guide](https://platform.openai.com/docs/guides/prompt-engineering)

---

### 4. ElevenLabs API (Text-to-Speech)

**Decision**: ElevenLabs `text-to-speech` endpoint with fixed voice, MP3 output

**Rationale**:
- **Voice quality**: Most natural-sounding TTS for conversational narration
- **Consistent voice**: Single voice ID maintains brand consistency
- **MP3 output**: Universal browser support, good compression
- **Fast generation**: Typically <3s for 15-25s audio

**Alternatives Considered**:
- Google Cloud TTS: Good quality but more robotic, less conversational
- Amazon Polly: Similar quality to Google, but ElevenLabs more natural
- Browser Web Speech API: Free but poor quality, inconsistent across devices

**Best Practices**:
- Select a conversational voice (e.g., "Rachel", "Antoni") for friendly tone
- Use default stability/clarity settings for natural speech
- Request MP3 format with 128kbps bitrate for quality/size balance
- Cache generated audio in memory for session duration
- Stream audio via GET endpoint to client for playback

**Audio Handling Strategy**:
- Generate all audio during drive pack creation (before user starts driving)
- Store MP3 buffers in memory map: `{callout_id: buffer}`
- Serve via GET `/api/voice?id=callout_X` with `audio/mpeg` content type
- Client uses `<audio>` element with returned URL

**Resources**:
- [ElevenLabs API Documentation](https://docs.elevenlabs.io/api-reference/text-to-speech)
- [Voice Library](https://elevenlabs.io/voice-library)

---

### 5. Vitest (Testing Framework)

**Decision**: Vitest for unit and integration tests

**Rationale**:
- **Vite-native**: Zero config integration with SvelteKit's Vite setup
- **Fast execution**: ESM-native, instant HMR for tests
- **Jest-compatible API**: Familiar API for most developers
- **UI mode**: Built-in test UI for debugging

**Alternatives Considered**:
- Jest: More mature but slower, requires additional config for ESM
- Mocha + Chai: Flexible but more setup required

**Test Strategy**:

**Unit Tests (High Priority)**:
- `lib/geo.js`: Polyline decoding, distance calculations, route projection
- `lib/triggerEngine.js`: Callout triggering logic, cooldown enforcement, range detection

**Integration Tests (Medium Priority)**:
- API endpoints: Mock external services (Google, OpenAI, ElevenLabs)
- Drive Pack generation: End-to-end orchestration flow

**E2E Tests (Lower Priority for MVP)**:
- User journey: Route planning → generation → navigation → audio playback
- Browser-based testing with Playwright or similar

**Best Practices**:
- Write tests FIRST (TDD) for `geo.js` and `triggerEngine.js`
- Use explicit test cases from initial thoughts PDF
- Mock external API calls in integration tests
- Aim for ≥80% coverage on core utilities
- Use `describe`/`it`/`expect` structure for readability

**Resources**:
- [Vitest Documentation](https://vitest.dev/)
- [Testing SvelteKit Apps](https://kit.svelte.dev/docs/testing)

---

### 6. Tailwind CSS (Styling)

**Decision**: Tailwind CSS for utility-first styling

**Rationale**:
- **Mobile-first**: Built-in responsive modifiers
- **Small bundle**: Purges unused classes in production
- **Fast iteration**: No context switching to CSS files
- **Design consistency**: Predefined spacing, colors, typography

**Best Practices**:
- Use mobile-first breakpoints (`sm:`, `md:`, `lg:`)
- Create component classes for repeated patterns in `app.css`
- Use Tailwind's color palette for consistency
- Leverage `h-screen`, `w-screen` for fullscreen mobile layout
- Use `touch-none` to prevent unwanted gestures on map

**Mobile-Specific Considerations**:
- Touch targets ≥44px: Use `p-3` or larger for buttons
- Avoid hover states: Use `:active` or `:focus` for mobile
- Fixed positioning for UI overlays (instruction panel, audio controls)

**Resources**:
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [Mobile-First Design](https://tailwindcss.com/docs/responsive-design)

---

## Implementation Patterns

### 7. Geolocation & Position Tracking

**Pattern**: Use Geolocation API with `watchPosition()` for continuous tracking

**Best Practices**:
- Request permission on drive screen mount
- Handle permission denial gracefully with clear messaging
- Use `watchPosition()` with `enableHighAccuracy: true`
- Set `maximumAge: 0` to ensure fresh readings
- Set `timeout: 10000` (10s) to avoid hanging on poor GPS
- Implement error handling for `PERMISSION_DENIED`, `POSITION_UNAVAILABLE`, `TIMEOUT`
- Clean up watcher on component unmount

**Example Code Pattern**:
```javascript
let watchId;
onMount(() => {
  watchId = navigator.geolocation.watchPosition(
    handlePosition,
    handleError,
    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
  );
});

onDestroy(() => {
  if (watchId) navigator.geolocation.clearWatch(watchId);
});
```

---

### 8. Audio Autoplay Compliance

**Pattern**: Require explicit user gesture before audio playback

**iOS/Chrome Autoplay Policies**:
- Audio cannot autoplay until user interacts with the page
- Solution: "Start Drive" button that initializes audio context
- Once unlocked, audio can play automatically in response to position updates

**Implementation**:
- Show "Start Drive" button after drive generation
- On click, play a silent audio file to unlock audio context
- Then enable automatic trigger-based playback

---

### 9. Callout Selection Algorithm

**Pattern**: Hierarchical geographic relevance with quality over quantity

**Candidate Types**:
1. **Start-of-drive**: First city/town from origin
2. **City boundaries**: Major city entries along route
3. **Points of Interest**: Notable landmarks, parks, historical sites
4. **Destination area**: Final approach narration

**Selection Logic**:
- Parse route steps for administrative area changes (city/county level)
- Query nearby POIs at strategic intervals (every 5-10km)
- Prioritize higher-level geographic entities (city > neighborhood > street)
- Enforce spacing: Minimum 2km between callouts (adjustable)
- Balance density: 3-5 callouts for typical 10-30 mile route

**Resources**:
- Google Places API for POI enrichment (optional for MVP)
- Reverse geocoding for administrative area detection

---

### 10. Error Handling Strategy

**External API Failures**:
- Google Directions failure → Clear error message, retry option
- OpenAI narration failure → Skip callout, continue with others (graceful degradation)
- ElevenLabs TTS failure → Skip callout, log error, continue

**Location Services**:
- Permission denied → Modal with instructions to enable location
- Signal lost → Display "GPS signal lost" indicator, pause audio triggers
- Accuracy low → Show warning but continue tracking

**User Experience**:
- Never block completely on partial failures
- Provide actionable error messages
- Allow retry for recoverable errors
- Log failures for debugging

---

## Open Questions & Decisions

### Q1: Audio Storage Strategy
**Decision**: In-memory storage for MVP
- Store MP3 buffers in Map object: `audioCache = new Map()`
- Serve via GET `/api/voice?id=X` streaming from memory
- No persistence needed (ephemeral session)
- Alternative: Write to `/tmp/` and serve as static files (more scalable but unnecessary for MVP)

### Q2: Drive Pack ID Generation
**Decision**: Timestamp-based IDs
- Format: `drive_${Date.now()}`
- Simple, unique enough for single-user MVP
- No collision risk in ephemeral sessions

### Q3: SvelteKit Rendering Strategy
**Decision**: Client-side rendering (CSR) for drive screen
- Use `export const ssr = false` in drive page to ensure browser APIs available
- Home page can use SSR for faster initial load
- API routes are server-only by default

### Q4: Environment Variables
**Decision**: Use `.env` file (not committed)
- `GOOGLE_MAPS_API_KEY`
- `OPENAI_API_KEY`
- `ELEVENLABS_API_KEY`
- Include `.env.example` with placeholder values
- Access via `import.meta.env.VITE_*` (frontend) or `process.env.*` (server)

---

## Performance Optimization Notes

### Critical Path Optimization
1. **Drive Generation** (<45s target):
   - Parallelize narration + voice generation per callout
   - Use Promise.all() for concurrent API calls
   - Early return with partial results if some callouts fail

2. **Frontend Bundle Size**:
   - Lazy load Google Maps API only on home page
   - Code-split drive screen to reduce initial bundle
   - Use SvelteKit's automatic code splitting

3. **Position Update Frequency**:
   - Throttle position updates to max 1/second to avoid excessive calculations
   - Only trigger route projection when position changes significantly (>10m)

---

## Security Considerations

### API Key Protection
- **Frontend**: Restrict Google Maps API key by HTTP referrer
- **Backend**: Restrict Google Directions API key by server IP
- **Secrets**: Never commit `.env`, use environment variables in production

### Input Validation
- Sanitize origin/destination inputs before passing to Google API
- Validate Drive Pack IDs before serving audio
- Rate limit API endpoints to prevent abuse

---

## Summary

All technology choices are validated and documented. No further research required. Proceed to Phase 1 (Design & Contracts) with confidence in the selected stack. The combination of SvelteKit + Google Maps + OpenAI + ElevenLabs provides a robust foundation for the MVP while maintaining simplicity and fast iteration speed.

**Phase 0 Complete** ✅
