# Implementation Plan: Audio-Narrated Driving Experience

**Branch**: `001-audio-narrated-drives` | **Date**: 2025-11-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-audio-narrated-drives/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Build an MVP mobile web application that generates audio-narrated driving experiences. Users enter origin and destination, the system generates a route with pre-built audio narration about interesting locations along the way, then provides real-time position tracking and location-triggered audio playback during the drive. The application is ephemeral (session-only), foreground-only, and targets mobile browsers (Android Chrome, iOS Safari).

## Technical Context

**Language/Version**: JavaScript (ES2022+, no TypeScript), Node.js 18+
**Primary Dependencies**: SvelteKit (latest), Tailwind CSS, Google Maps JavaScript API, Google Directions API, OpenAI API, ElevenLabs API
**Storage**: None (ephemeral in-memory or /tmp for audio files)
**Testing**: Vitest (unit tests for geo utilities, trigger engine)
**Target Platform**: Mobile web (Android Chrome, iOS Safari), foreground-only
**Project Type**: Web application (SvelteKit full-stack with server routes)
**Performance Goals**: Drive generation <45s for typical routes, audio triggers within 5s of entering range, position updates every 3s, UI interactions <200ms, 60 FPS animations
**Constraints**: Foreground-only (no background location/audio), ephemeral sessions (no persistence), US/Canada only, pre-generated audio before drive starts, mobile browser autoplay policies (requires user gesture)
**Scale/Scope**: MVP single-user session, 3-5 callouts per typical drive, 2 main pages (home + drive screen), 3 API endpoints, 5 frontend utility modules

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

### I. Code Quality Standards ✅

- **Static Analysis**: ESLint configured for JavaScript, no TypeScript type checking needed per tech decision
- **Code Review**: All changes require peer review per standard workflow
- **Complexity Limits**: Functions ≤50 lines, cyclomatic complexity <10, SRP enforced
- **Clean Code**: Self-documenting code with clear naming, "why" comments, no magic values
- **Error Handling**: All API calls, location services, and external integrations have explicit error handling with actionable messages

**Status**: PASS - Standard quality gates apply

### II. Test-Driven Development (NON-NEGOTIABLE) ⚠️

- **TDD Workflow**: Required for all core logic (geo utilities, trigger engine)
- **Coverage Standards**: ≥80% for new code, 100% for critical paths
- **Test Types Required**:
  - **Unit Tests**: `lib/geo.js` (polyline decode, distance projection), `lib/triggerEngine.js` (cooldown logic, range detection) - EXPLICIT in spec
  - **Integration Tests**: API endpoints (`/api/drivepack`, `/api/narrate`, `/api/voice`) calling external services
  - **Contract Tests**: Drive Pack response schema, callout data structures
  - **End-to-End Tests**: User journey from route planning → drive generation → navigation with audio
- **Test Quality**: Vitest configured, specific test cases documented in initial thoughts PDF
- **Continuous Testing**: CI pipeline required before merge

**Status**: PASS with IMPLEMENTATION REQUIRED - Test cases explicitly defined in tech spec; must implement TDD workflow

### III. User Experience Consistency ✅

- **Design System**: Tailwind CSS for consistent styling
- **Accessibility (WCAG 2.1 AA)**: Mobile-first responsive design, touch targets ≥44px, semantic HTML, location/audio permission handling
- **Interaction Patterns**: Loading states ("building your drive..."), error recovery, play/pause controls, explicit "Start Drive" button for autoplay compliance
- **Responsive Design**: Mobile-first fullscreen layout for drive screen
- **Performance Perception**: Skeleton screens during drive generation, real-time position updates, optimistic UI
- **User Feedback**: Clear error messages, playback state indicators, current instruction display

**Status**: PASS - UX patterns defined in spec

### IV. Performance Requirements ✅

- **Response Time Standards**:
  - API endpoints: Drive generation <45s (p95 target per SC-001), individual narrate/voice calls must complete within this budget
  - Page loads: FCP <1.5s, TTI <3s
  - Position updates: Every 3s (SC-003)
  - Audio triggering: <5s from entering range (SC-002)
  - UI interactions: <200ms (SC-008)
- **Resource Limits**:
  - No persistent storage (ephemeral only)
  - Audio files: MP3 format, 15-25 second narrations
  - Bundle size: Not explicitly specified but SvelteKit + Tailwind optimized builds
- **Scalability**: MVP is single-user session; no multi-tenant concerns
- **Performance Monitoring**: Success criteria defined (SC-001 through SC-012)
- **Optimization**: Specific utilities identified for unit testing (geo calculations, trigger logic)

**Status**: PASS - Performance targets defined in success criteria

### V. Documentation Excellence ⚠️

- **Code Documentation**: Public APIs (lib modules), complex geo/trigger logic
- **Architecture Documentation**: High-level architecture provided in initial thoughts PDF; needs ADR for key decisions
- **User Documentation**: Quickstart guide required (Phase 1 output)
- **Runbook Documentation**: Environment setup (.env), API key configuration, deployment process
- **Documentation Testing**: Not yet defined
- **Living Documentation**: Must update with implementation

**Status**: PASS with IMPLEMENTATION REQUIRED - Quickstart and setup docs are Phase 1 deliverables

### Overall Gate Status: ✅ PASS TO PHASE 0

**Justification**: All constitutional requirements can be met. Two areas require active implementation (TDD workflow, documentation), but no principles are violated. Test cases are explicitly defined in the technical spec, demonstrating test-first thinking. Proceed to research phase.

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
roadtripper/
├── src/
│   ├── routes/
│   │   ├── +page.svelte                    # Home page: origin/destination input
│   │   ├── drive/
│   │   │   └── [id]/
│   │   │       └── +page.svelte            # Drive screen: map + audio playback
│   │   └── api/
│   │       ├── drivepack/
│   │       │   └── +server.js              # POST: orchestrate route → callouts → audio
│   │       ├── narrate/
│   │       │   └── +server.js              # POST: OpenAI text generation
│   │       └── voice/
│   │           └── +server.js              # POST/GET: ElevenLabs TTS + streaming
│   ├── lib/
│   │   ├── googleMap.js                    # Google Maps initialization, polyline, marker
│   │   ├── geo.js                          # Polyline decode, distance calculations, projection
│   │   ├── triggerEngine.js                # Location-based audio trigger logic
│   │   └── audioPlayer.js                  # Audio queue management, playback control
│   └── app.css                             # Tailwind imports
├── tests/
│   ├── unit/
│   │   ├── geo.test.js                     # Unit tests for geo utilities
│   │   └── triggerEngine.test.js           # Unit tests for trigger logic
│   ├── integration/
│   │   └── api.test.js                     # API endpoint integration tests
│   └── e2e/
│       └── drive-journey.test.js           # End-to-end user journey tests
├── static/
│   └── [static assets]
├── .env                                     # API keys (not committed)
├── .env.example                            # API key template
├── svelte.config.js                        # SvelteKit configuration
├── tailwind.config.js                      # Tailwind CSS configuration
├── vite.config.js                          # Vite + Vitest configuration
└── package.json                            # Dependencies
```

**Structure Decision**: SvelteKit full-stack monorepo (Option 2 variant). Frontend and backend live in the same repository using SvelteKit's server routes pattern. This eliminates the need for separate backend/frontend directories since SvelteKit handles both in `src/routes/`. API endpoints are server routes under `src/routes/api/`, and pages are Svelte components under `src/routes/`. Shared utilities live in `src/lib/`. This structure matches the "same repo" architecture specified in the initial thoughts PDF.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitutional violations requiring justification. All complexity is justified by functional requirements (geo calculations for position tracking, trigger engine for audio timing, external API integrations for core features).

---

## Phase Completion Summary

### ✅ Phase 0: Research & Outline (COMPLETE)

**Deliverable**: [`research.md`](./research.md)

**Key Findings**:

- All technology choices validated (SvelteKit, Google Maps, OpenAI, ElevenLabs)
- No "NEEDS CLARIFICATION" items - technical stack fully defined
- Best practices documented for each technology
- Implementation patterns defined for geolocation, audio autoplay, error handling
- Performance optimization strategies identified

**Status**: All research questions resolved. Ready for design phase.

---

### ✅ Phase 1: Design & Contracts (COMPLETE)

**Deliverables**:

1. [`data-model.md`](./data-model.md) - Complete entity definitions
2. [`contracts/`](./contracts/) - API contract specifications
   - `api-drivepack.json` - Drive Pack generation endpoint
   - `api-narrate.json` - OpenAI narration endpoint
   - `api-voice.json` - ElevenLabs TTS endpoint
   - `README.md` - Contract testing guidelines
3. [`quickstart.md`](./quickstart.md) - Developer setup guide
4. `CLAUDE.md` - Agent context updated with tech stack

**Key Artifacts**:

- **Data Model**: 8 core entities defined (Drive Pack, Route Step, Callout, User Position, etc.)
- **API Contracts**: 3 endpoints fully specified with request/response schemas
- **Project Structure**: SvelteKit monorepo structure defined
- **Validation Rules**: Data integrity constraints documented
- **Error Handling**: Consistent error response format established

**Status**: Design complete. All contracts documented. Ready for task generation.

---

### Constitution Re-Check (Post-Design)

Reviewing constitution compliance after Phase 1 design:

**I. Code Quality Standards** ✅

- ESLint configuration planned for JavaScript
- Project structure supports SRP with clear module boundaries
- Error handling patterns defined across all APIs

**II. Test-Driven Development** ✅

- Test strategy defined: unit tests for `geo.js` and `triggerEngine.js`
- Integration tests for API endpoints planned
- Specific test cases identified in research.md
- Vitest configured, ready for TDD workflow

**III. User Experience Consistency** ✅

- Tailwind CSS design system selected
- Mobile-first responsive patterns defined
- Loading states, error recovery, and feedback mechanisms specified
- Accessibility considerations documented (WCAG 2.1 AA targets)

**IV. Performance Requirements** ✅

- Response time targets defined (<45s drive generation, <5s audio trigger)
- Resource limits specified (ephemeral storage, MP3 format)
- Optimization strategies identified (parallel API calls, lazy loading)

**V. Documentation Excellence** ✅

- Architecture documented in research.md
- API contracts complete with examples
- Quickstart guide created for onboarding
- Data model fully specified

**Final Status**: ✅ **ALL CONSTITUTIONAL REQUIREMENTS MET**

No violations. No complexity justifications needed. Proceed to Phase 2 (Task Generation).

---

## Next Steps

**Phase 2: Task Generation** (NOT part of `/speckit.plan` - use `/speckit.tasks`)

Run the following command to generate actionable tasks:

```bash
/speckit.tasks
```

This will create `tasks.md` with:

- Dependency-ordered task breakdown
- Phase grouping (foundation → integration → testing)
- Parallel execution opportunities marked
- File references for implementation

**After Task Generation**:

1. Run `/speckit.analyze` to verify consistency across spec, plan, and tasks
2. Run `/speckit.implement` to begin execution
3. Follow TDD workflow: write tests first, verify they fail, implement to pass

---

**Branch**: `001-audio-narrated-drives`
**Plan Status**: ✅ COMPLETE
**Date**: 2025-11-01
**Ready for**: Task generation and implementation
