# Tasks: Audio-Narrated Driving Experience

**Feature**: 001-audio-narrated-drives
**Branch**: `001-audio-narrated-drives`
**Input**: Design documents from `/specs/001-audio-narrated-drives/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: ✅ REQUIRED - TDD is a constitutional requirement (non-negotiable)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Include exact file paths in descriptions

## Path Conventions

Based on plan.md structure:
- **Frontend pages**: `src/routes/`
- **API endpoints**: `src/routes/api/`
- **Utilities**: `src/lib/`
- **Tests**: `tests/unit/`, `tests/integration/`, `tests/e2e/`
- **Config**: Root directory

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [x] T001 Initialize SvelteKit project with JavaScript (no TypeScript) in repository root
- [x] T002 [P] Install dependencies: SvelteKit, Tailwind CSS, Vitest in package.json
- [x] T003 [P] Configure Tailwind CSS in tailwind.config.js and src/app.css
- [x] T004 [P] Configure Vitest in vite.config.js for unit and integration tests
- [x] T005 [P] Configure ESLint for JavaScript in eslint.config.js
- [x] T006 [P] Create .env.example with API key placeholders (GOOGLE_MAPS_API_KEY, OPENAI_API_KEY, ELEVENLABS_API_KEY)
- [x] T007 [P] Create .gitignore with .env, node_modules, .svelte-kit, build
- [x] T008 Create project structure: src/routes/, src/lib/, tests/unit/, tests/integration/, tests/e2e/

**Checkpoint**: ✅ Project structure initialized, dependencies installed

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Utility Libraries (All User Stories Depend On These)

- [x] T009 [P] **TDD**: Write unit tests for polyline decode in tests/unit/geo.test.js (FR-005)
- [x] T010 [P] **TDD**: Write unit tests for distance calculations in tests/unit/geo.test.js (FR-018)
- [x] T011 [P] **TDD**: Write unit tests for route projection in tests/unit/geo.test.js (FR-018)
- [x] T012 Implement polyline decoding in src/lib/geo.js (make T009 pass)
- [x] T013 Implement distance table builder in src/lib/geo.js (make T010 pass)
- [x] T014 Implement route projection (lat/lng → offset_m) in src/lib/geo.js (make T011 pass)

### Trigger Engine (US3 Depends On This)

- [x] T015 [P] **TDD**: Write unit tests for trigger range detection in tests/unit/triggerEngine.test.js (FR-021, FR-022)
- [x] T016 [P] **TDD**: Write unit tests for minimum gap enforcement in tests/unit/triggerEngine.test.js (FR-023, FR-024)
- [x] T017 [P] **TDD**: Write unit tests for played callout tracking in tests/unit/triggerEngine.test.js (FR-025, FR-026)
- [x] T018 Implement trigger engine factory in src/lib/triggerEngine.js (make T015-T017 pass)

### Google Maps Integration (US1, US2 Depend On This)

- [x] T019 [P] Implement Google Maps initialization in src/lib/googleMap.js (FR-012)
- [x] T020 [P] Implement polyline rendering in src/lib/googleMap.js (FR-012)
- [x] T021 [P] Implement position marker management in src/lib/googleMap.js (FR-013, FR-015)

### Audio Player (US3 Depends On This)

- [x] T022 Implement audio player with queue management in src/lib/audioPlayer.js (FR-027, FR-028, FR-031)

**Checkpoint**: ✅ Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Plan and Generate Drive with Audio Narration (Priority: P1) 🎯 MVP CORE

**Goal**: Users can enter origin/destination and receive a complete Drive Pack with pre-generated audio narration

**Independent Test**: Enter "Bothell, WA" → "Lake Forest Park, WA", receive Drive Pack with route, steps, and 3-5 callouts with audio URLs

**Requirements**: FR-001 through FR-011

### Contract Tests for User Story 1 (TDD Required)

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation**

- [ ] T023 [P] [US1] **TDD**: Contract test for POST /api/drivepack in tests/integration/api-drivepack.test.js (FR-005, FR-009)
- [ ] T024 [P] [US1] **TDD**: Contract test for POST /api/narrate in tests/integration/api-narrate.test.js (FR-007)
- [ ] T025 [P] [US1] **TDD**: Contract test for POST /api/voice in tests/integration/api-voice.test.js (FR-008)
- [ ] T026 [P] [US1] **TDD**: Contract test for GET /api/voice?id=X in tests/integration/api-voice.test.js (audio streaming)

### API Implementation for User Story 1

- [ ] T027 [US1] Implement POST /api/narrate endpoint in src/routes/api/narrate/+server.js (make T024 pass, FR-007)
- [ ] T028 [US1] Implement POST /api/voice endpoint in src/routes/api/voice/+server.js (make T025 pass, FR-008)
- [ ] T029 [US1] Implement GET /api/voice endpoint in src/routes/api/voice/+server.js (make T026 pass, audio streaming)
- [ ] T030 [US1] Implement callout selection algorithm in src/routes/api/drivepack/+server.js (FR-006)
- [ ] T031 [US1] Implement Drive Pack orchestration in src/routes/api/drivepack/+server.js (make T023 pass, FR-005, FR-009, FR-010)
- [ ] T032 [US1] Add error handling for invalid locations in src/routes/api/drivepack/+server.js (FR-035, FR-036, FR-037)
- [ ] T033 [US1] Add graceful degradation for partial callout failures in src/routes/api/drivepack/+server.js (FR-038)

### Frontend Implementation for User Story 1

- [ ] T034 [P] [US1] Create home page with origin/destination inputs in src/routes/+page.svelte (FR-001, FR-002, FR-003)
- [ ] T035 [US1] Add form validation and submit handler in src/routes/+page.svelte (FR-003)
- [ ] T036 [US1] Implement loading state "building your drive..." in src/routes/+page.svelte (FR-004)
- [ ] T037 [US1] Implement navigation to drive screen on success in src/routes/+page.svelte (FR-010)
- [ ] T038 [US1] Add error display and retry mechanism in src/routes/+page.svelte (FR-035, FR-037)

### End-to-End Test for User Story 1

- [ ] T039 [US1] **TDD**: E2E test for complete drive generation journey in tests/e2e/drive-generation.test.js (US1 acceptance scenarios)

**Checkpoint**: At this point, User Story 1 should be fully functional - users can generate drives with audio

---

## Phase 4: User Story 3 - Hear Location-Based Audio Narration (Priority: P1) 🎯 MVP CORE

**Goal**: During a drive, audio automatically triggers at the correct geographic locations with proper timing rules

**Independent Test**: Simulate driving a route, verify callouts trigger within 150m range, respect 60s minimum gap, don't interrupt playing audio

**Requirements**: FR-021 through FR-031

**Note**: US3 is implemented before US2 because audio narration is the unique value proposition (per spec)

### Integration Tests for User Story 3 (TDD Required)

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation**

- [ ] T040 [P] [US3] **TDD**: Integration test for audio triggering logic in tests/integration/audio-trigger.test.js (FR-021, FR-022)
- [ ] T041 [P] [US3] **TDD**: Integration test for minimum gap enforcement in tests/integration/audio-trigger.test.js (FR-023, FR-024)
- [ ] T042 [P] [US3] **TDD**: Integration test for playback control in tests/integration/audio-playback.test.js (FR-027, FR-028)

### Implementation for User Story 3

- [ ] T043 [US3] Create drive screen page structure in src/routes/drive/[id]/+page.svelte (basic layout)
- [ ] T044 [US3] Load Drive Pack from page data or store in src/routes/drive/[id]/+page.svelte (FR-011)
- [ ] T045 [US3] Add "Start Drive" button for audio unlock in src/routes/drive/[id]/+page.svelte (FR-027, FR-040)
- [ ] T046 [US3] Integrate trigger engine with position updates in src/routes/drive/[id]/+page.svelte (make T040 pass, FR-021)
- [ ] T047 [US3] Implement automatic audio playback on trigger in src/routes/drive/[id]/+page.svelte (make T040, T041 pass, FR-021-FR-026)
- [ ] T048 [US3] Add play/pause controls in src/routes/drive/[id]/+page.svelte (make T042 pass, FR-028)
- [ ] T049 [US3] Display "Now playing" panel with callout text in src/routes/drive/[id]/+page.svelte (FR-029, FR-030)
- [ ] T050 [US3] Handle audio playback state updates in src/routes/drive/[id]/+page.svelte (FR-029, FR-030)

### End-to-End Test for User Story 3

- [ ] T051 [US3] **TDD**: E2E test for complete audio playback journey in tests/e2e/audio-narration.test.js (US3 acceptance scenarios)

**Checkpoint**: At this point, User Stories 1 AND 3 should work together - users can generate and hear audio narration

---

## Phase 5: User Story 2 - Navigate with Real-Time Position Tracking (Priority: P2)

**Goal**: Users see their current position on the map and turn-by-turn instructions update in real-time

**Independent Test**: Grant location permission, observe position marker moving on map, see instruction panel update

**Requirements**: FR-012 through FR-020, FR-032 through FR-034

### Integration Tests for User Story 2 (TDD Required)

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation**

- [ ] T052 [P] [US2] **TDD**: Integration test for location permission handling in tests/integration/location-tracking.test.js (FR-016, FR-019)
- [ ] T053 [P] [US2] **TDD**: Integration test for position updates in tests/integration/location-tracking.test.js (FR-017, FR-018)
- [ ] T054 [P] [US2] **TDD**: Integration test for instruction panel updates in tests/integration/navigation-instructions.test.js (FR-032, FR-033)

### Implementation for User Story 2

- [ ] T055 [US2] Initialize Google Maps in drive screen in src/routes/drive/[id]/+page.svelte (make T053 partially pass, FR-012)
- [ ] T056 [US2] Render route polyline on map in src/routes/drive/[id]/+page.svelte (FR-012, FR-014)
- [ ] T057 [US2] Request location permission on mount in src/routes/drive/[id]/+page.svelte (make T052 pass, FR-016, FR-019)
- [ ] T058 [US2] Start watchPosition() for continuous tracking in src/routes/drive/[id]/+page.svelte (make T053 pass, FR-017)
- [ ] T059 [US2] Update position marker on map in src/routes/drive/[id]/+page.svelte (FR-015, FR-018)
- [ ] T060 [US2] Handle location errors gracefully in src/routes/drive/[id]/+page.svelte (FR-019, FR-020)
- [ ] T061 [US2] Calculate current route step based on offset_m in src/routes/drive/[id]/+page.svelte (FR-018, FR-032)
- [ ] T062 [US2] Display current turn-by-turn instruction in top panel in src/routes/drive/[id]/+page.svelte (make T054 pass, FR-032, FR-033, FR-034)
- [ ] T063 [US2] Cleanup watchPosition() on unmount in src/routes/drive/[id]/+page.svelte (cleanup)

### End-to-End Test for User Story 2

- [ ] T064 [US2] **TDD**: E2E test for complete navigation journey in tests/e2e/position-tracking.test.js (US2 acceptance scenarios)

**Checkpoint**: All core features (US1, US2, US3) should now be independently functional

---

## Phase 6: User Story 4 - Receive Contextual Information About Route Steps (Priority: P3)

**Goal**: Turn-by-turn instructions are displayed clearly and update as the user progresses through route steps

**Independent Test**: Load any drive, verify instruction panel shows step info (distance, direction) that updates with position

**Requirements**: FR-032 through FR-034 (enhanced)

**Note**: Much of US4 is already implemented in US2 (instruction panel). This phase adds enhancements.

### Implementation for User Story 4

- [ ] T065 [P] [US4] Enhance instruction panel with distance formatting in src/routes/drive/[id]/+page.svelte (FR-034)
- [ ] T066 [P] [US4] Add arrival indication for final step in src/routes/drive/[id]/+page.svelte (FR-034)
- [ ] T067 [US4] Add maneuver icons (if available from Google) in src/routes/drive/[id]/+page.svelte (enhancement)

### End-to-End Test for User Story 4

- [ ] T068 [US4] **TDD**: E2E test for instruction panel behavior in tests/e2e/navigation-instructions.test.js (US4 acceptance scenarios)

**Checkpoint**: All user stories (US1, US2, US3, US4) should be independently functional

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements, optimizations, and validation across all user stories

### Mobile Optimization

- [ ] T069 [P] Add responsive mobile layout with Tailwind in src/routes/+page.svelte
- [ ] T070 [P] Add responsive mobile layout with Tailwind in src/routes/drive/[id]/+page.svelte
- [ ] T071 [P] Ensure touch targets ≥44px in src/routes/drive/[id]/+page.svelte (FR-039, accessibility)
- [ ] T072 [P] Add "disable auto-lock" guidance message in src/routes/drive/[id]/+page.svelte (FR-040, FR-041)

### Performance Optimization

- [ ] T073 [P] Parallelize callout generation with Promise.all() in src/routes/api/drivepack/+server.js (SC-001)
- [ ] T074 [P] Add timeout handling (45s) to drive generation in src/routes/api/drivepack/+server.js (SC-001)
- [ ] T075 [P] Throttle position updates to max 1/second in src/routes/drive/[id]/+page.svelte (optimization)

### Error Handling & Edge Cases

- [ ] T076 [P] Add US/Canada region validation in src/routes/api/drivepack/+server.js (assumptions)
- [ ] T077 [P] Handle empty callout arrays gracefully in src/routes/drive/[id]/+page.svelte (edge case)
- [ ] T078 [P] Add GPS signal quality indicator in src/routes/drive/[id]/+page.svelte (FR-020)

### Documentation & Validation

- [ ] T079 [P] Create .env with actual API keys (per quickstart.md instructions)
- [ ] T080 [P] Test drive generation with Bothell → Lake Forest Park route (per quickstart.md)
- [ ] T081 [P] Test drive generation with Seattle → Bellingham route (per quickstart.md)
- [ ] T082 [P] Validate all edge cases from spec.md Edge Cases section
- [ ] T083 Run complete test suite (npm run test) and ensure ≥80% coverage (constitutional requirement)
- [ ] T084 Run linter (npm run lint) and fix all warnings (constitutional requirement)
- [ ] T085 Validate quickstart.md steps work for new developer setup

### Security

- [ ] T086 [P] Add input sanitization for origin/destination in src/routes/api/drivepack/+server.js (security)
- [ ] T087 [P] Add rate limiting to API endpoints (production readiness)
- [ ] T088 [P] Verify API keys not exposed in frontend bundle (security audit)

**Checkpoint**: Feature complete, tested, documented, and ready for deployment

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational - Can start after Phase 2
- **User Story 3 (Phase 4)**: Depends on Foundational - Can start after Phase 2 (prioritized before US2 due to P1 priority)
- **User Story 2 (Phase 5)**: Depends on Foundational - Can start after Phase 2
- **User Story 4 (Phase 6)**: Depends on US2 (instruction panel) - Start after Phase 5
- **Polish (Phase 7)**: Depends on desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 3 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P2)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 4 (P3)**: Depends on US2 (instruction panel component) - Should start after US2

### Within Each User Story

**TDD Workflow (Constitutional Requirement)**:
1. Tests MUST be written FIRST
2. Verify tests FAIL before implementation
3. Implement to make tests PASS (Red-Green-Refactor)
4. Refactor as needed

**Implementation Order**:
- Contract/Integration tests before implementation
- API endpoints before frontend integration
- Core functionality before error handling
- Story complete before moving to next priority

### Parallel Opportunities

**Phase 1 (Setup)**: Tasks T002-T007 can all run in parallel

**Phase 2 (Foundational)**:
- Geo tests (T009-T011) can run in parallel
- Trigger tests (T015-T017) can run in parallel
- Google Maps utilities (T019-T021) can run in parallel
- After tests pass: Geo implementation (T012-T014) sequential
- After tests pass: Trigger implementation (T018) follows tests

**Phase 3 (US1)**: Contract tests (T023-T026) can run in parallel

**Phase 4 (US3)**: Integration tests (T040-T042) can run in parallel

**Phase 5 (US2)**: Integration tests (T052-T054) can run in parallel

**Phase 6 (US4)**: Tasks T065-T066 can run in parallel

**Phase 7 (Polish)**: Most tasks marked [P] can run in parallel

**Cross-Story Parallelization**:
- US1, US2, US3 can all be worked on in parallel after Foundational phase (Phase 2) completes
- Different team members can implement different user stories simultaneously

---

## Parallel Example: Foundational Phase

```bash
# After Setup complete, launch all foundational tests together:
Task: "TDD: Write unit tests for polyline decode in tests/unit/geo.test.js"
Task: "TDD: Write unit tests for distance calculations in tests/unit/geo.test.js"
Task: "TDD: Write unit tests for route projection in tests/unit/geo.test.js"
Task: "TDD: Write unit tests for trigger range detection in tests/unit/triggerEngine.test.js"
Task: "TDD: Write unit tests for minimum gap enforcement in tests/unit/triggerEngine.test.js"
Task: "TDD: Write unit tests for played callout tracking in tests/unit/triggerEngine.test.js"

# Then implement to make tests pass (sequential within each module):
# Geo module: T012 → T013 → T014
# Trigger module: T018
# Google Maps module: T019, T020, T021 in parallel
# Audio module: T022
```

---

## Parallel Example: User Story 1

```bash
# Launch all contract tests for User Story 1 together:
Task: "Contract test for POST /api/drivepack in tests/integration/api-drivepack.test.js"
Task: "Contract test for POST /api/narrate in tests/integration/api-narrate.test.js"
Task: "Contract test for POST /api/voice in tests/integration/api-voice.test.js"
Task: "Contract test for GET /api/voice?id=X in tests/integration/api-voice.test.js"

# Then implement endpoints sequentially (due to dependencies):
# T027 (/api/narrate) → T028 (/api/voice POST) → T029 (/api/voice GET) → T030-T031 (/api/drivepack orchestration)

# Frontend components (after API ready):
# T034 (home page structure) → T035-T038 (validation, loading, navigation, errors)
```

---

## Implementation Strategy

### MVP First (User Stories 1 + 3 Only - Core Value Proposition)

**Recommended for initial deployment:**

1. Complete Phase 1: Setup (T001-T008)
2. Complete Phase 2: Foundational (T009-T022) - CRITICAL, blocks all stories
3. Complete Phase 3: User Story 1 (T023-T039) - Drive generation with audio
4. Complete Phase 4: User Story 3 (T040-T051) - Audio playback with triggers
5. **STOP and VALIDATE**: Test US1 + US3 together independently
6. Deploy/demo MVP (users can generate drives and hear narration)

**Why this order**: US1 and US3 together deliver the unique value proposition (audio-narrated drives). US2 (position tracking) is essential but not the differentiator. US3 is implemented before US2 because automated storytelling is what makes this app special.

### MVP + Navigation (User Stories 1 + 2 + 3 - Full Experience)

**Recommended for beta launch:**

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. Complete Phase 4: User Story 3
5. Complete Phase 5: User Story 2 (T052-T064) - Position tracking and map display
6. **VALIDATE**: Test all three stories together
7. Deploy/demo beta (full navigation + audio experience)

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Partial demo (drive generation works)
3. Add User Story 3 → Test independently → Deploy MVP (audio narration works!)
4. Add User Story 2 → Test independently → Deploy Beta (full navigation works)
5. Add User Story 4 → Test independently → Deploy v1.0 (enhanced instructions)
6. Add Polish → Test completely → Deploy production
7. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. **Team completes Setup + Foundational together** (T001-T022)
2. **Once Foundational is done, split work**:
   - Developer A: User Story 1 (T023-T039) - Drive generation
   - Developer B: User Story 3 (T040-T051) - Audio playback
   - Developer C: User Story 2 (T052-T064) - Position tracking
3. **Integration point**: After all three complete, integrate and test together
4. Developer D: User Story 4 (T065-T068) - Instructions enhancement
5. **Everyone**: Polish phase (T069-T088) - Split by expertise

---

## Task Statistics

- **Total Tasks**: 88
- **Setup Phase**: 8 tasks
- **Foundational Phase**: 14 tasks (BLOCKS all user stories)
- **User Story 1 (P1)**: 17 tasks (includes 4 TDD tests)
- **User Story 3 (P1)**: 12 tasks (includes 3 TDD tests + 1 E2E)
- **User Story 2 (P2)**: 13 tasks (includes 3 TDD tests + 1 E2E)
- **User Story 4 (P3)**: 4 tasks (includes 1 TDD test)
- **Polish Phase**: 20 tasks

**Parallel Opportunities**: 46 tasks marked [P] can run in parallel (52% parallelizable)

**Test Tasks**: 15 TDD/contract/integration tests + 4 E2E tests = 19 test tasks (22% of total)

**MVP Scope** (US1 + US3): 8 setup + 14 foundational + 17 US1 + 12 US3 = **51 tasks** for minimum viable product

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- TDD workflow is REQUIRED (constitutional mandate): Write tests first, verify they fail, then implement
- Verify tests fail before implementing (Red-Green-Refactor)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- US3 prioritized before US2 because audio narration is the unique value proposition (per spec priority analysis)
- Foundational phase (Phase 2) is CRITICAL - must complete before any user story work begins
- Tests use Vitest as specified in plan.md
- All file paths follow SvelteKit monorepo structure from plan.md

---

**Ready for**: `/speckit.implement` to begin TDD-driven implementation
