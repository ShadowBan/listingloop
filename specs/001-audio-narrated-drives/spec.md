# Feature Specification: Audio-Narrated Driving Experience

**Feature Branch**: `001-audio-narrated-drives`
**Created**: 2025-11-01
**Status**: Draft
**Input**: User description: "I have an app description for you set up in @docs/intialthroughs.pdf please read it for my inital toughts on what we are trying to build for an MVP"

## Clarifications

### Session 2025-11-01

- Q: What is the lifecycle of a generated Drive Pack? → A: Ephemeral per session - Drive Pack exists only while browser tab is open, lost on page close/refresh
- Q: What is the geographic scope for route generation? → A: US and Canada only - North America markets for initial launch
- Q: What is the strategy for selecting which locations along a route receive audio callouts? → A: Automatic based on route features - System intelligently selects notable locations using hierarchical geographic relevance (street → neighborhood → town → city → state), prioritizing information nearest to user's position. Gaps in narration are acceptable.
- Q: What is the desired tone and personality for audio narration? → A: Informative companion tone - Friendly and conversational but factual, like a knowledgeable passenger
- Q: How should the system balance callout quantity vs quality? → A: Quality over quantity - Select only the most notable/interesting features with no minimum or maximum, prioritizing relevance. Balance avoiding excessive dead air while accepting gaps when no interesting features exist. Use cases range from long road trips to local town exploration.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Plan and Generate Drive with Audio Narration (Priority: P1)

A driver wants to plan a trip from their starting point to a destination and have the system generate a complete driving experience with pre-generated audio narration about places along the route.

**Why this priority**: This is the core MVP functionality - without the ability to generate a drive pack with route and audio, the entire application has no value. This represents the complete end-to-end workflow that makes the product unique.

**Independent Test**: Can be fully tested by entering an origin and destination, receiving a route with embedded audio narration points, and verifying that audio files are ready before the drive begins. Delivers complete value as a standalone road trip companion.

**Acceptance Scenarios**:

1. **Given** I am on the home screen, **When** I enter "Bothell, WA" as origin and "Lake Forest Park, WA" as destination and tap "Generate drive", **Then** the system shows a loading indicator with "building your drive..."
2. **Given** the system is building my drive, **When** route generation completes successfully, **Then** I am navigated to the drive screen with a visual route displayed and audio narration ready to play
3. **Given** my drive generation encounters an error (invalid location, no route found), **When** the error occurs, **Then** I see a clear error message explaining what went wrong and can try again

---

### User Story 2 - Navigate with Real-Time Position Tracking (Priority: P2)

While driving, the user sees their current position on a map along with the planned route, allowing them to confirm they're on the correct path and see upcoming turns.

**Why this priority**: Position tracking provides essential navigation feedback. Without it, users cannot orient themselves or verify they're following the route. However, the audio experience could theoretically work without visual positioning (like traditional radio), making this P2.

**Independent Test**: Can be tested by starting a drive, granting location permissions, and observing the position marker update on the map as the device moves. Delivers navigation confidence independently of audio playback.

**Acceptance Scenarios**:

1. **Given** I have navigated to the drive screen, **When** the page loads, **Then** the system requests location permission from my browser
2. **Given** I have granted location permission, **When** my device reports position updates, **Then** I see my current position marker moving on the map in real-time
3. **Given** I am viewing the map, **When** my position changes, **Then** the "Next" instruction panel updates to show my current driving step (e.g., "Continue on Main St for 1.2 mi")
4. **Given** the system cannot determine my location, **When** location services fail or are denied, **Then** I see a message explaining I need to enable location for the drive to work

---

### User Story 3 - Hear Location-Based Audio Narration (Priority: P1)

As the user drives along the route, the system automatically plays audio narration about interesting places they are passing, timed to trigger at the right geographic location.

**Why this priority**: This is the unique value proposition of the application - automated storytelling that responds to real position. Without this, it's just a map app. This must work for MVP.

**Independent Test**: Can be tested by simulating or actually driving a route and verifying that audio callouts trigger at the correct distances along the route, with appropriate cooldown periods between narrations. Delivers the "road trip companion" experience independently.

**Acceptance Scenarios**:

1. **Given** I am on the drive screen with location tracking active, **When** I reach within the trigger range of a callout point (e.g., within 150m of a city boundary), **Then** audio narration automatically begins playing about that location
2. **Given** audio is currently playing, **When** I reach another callout point, **Then** the new audio does not interrupt the current playback (waits for completion or minimum gap)
3. **Given** I have heard a narration, **When** less than the minimum gap time has elapsed (e.g., 60 seconds), **Then** no new narration triggers even if I pass other callout points
4. **Given** audio is playing, **When** I tap the play/pause control, **Then** the audio pauses or resumes accordingly
5. **Given** audio narration is active, **When** the audio finishes, **Then** the "Now playing" panel updates to show "Ready for next callout" or similar idle state

---

### User Story 4 - Receive Contextual Information About Route Steps (Priority: P3)

While driving, the user sees upcoming turn-by-turn instructions in a clear visual format, helping them prepare for navigation decisions.

**Why this priority**: While helpful for navigation clarity, this is supplementary to the core audio narration experience. Many users can follow the map visually or use audio callouts as primary guidance.

**Independent Test**: Can be tested by loading any drive and verifying that the instruction panel shows relevant step information (distance, direction) that updates as position changes. Delivers improved navigation clarity independently.

**Acceptance Scenarios**:

1. **Given** I am on the drive screen, **When** my position is within a route step, **Then** the top panel displays the current instruction (e.g., "Continue on 228th St SE for 0.5 mi")
2. **Given** I complete a route step and move to the next one, **When** my position crosses the step boundary, **Then** the instruction panel updates to show the new step
3. **Given** I am approaching my destination, **When** I am within the final route step, **Then** the instruction indicates arrival information

---

### Edge Cases

- What happens when the user denies location permissions? System displays a clear message that location is required and provides instructions to enable it in browser settings.
- What happens when location signal is lost mid-drive (tunnel, urban canyon)? System continues displaying last known position and pauses audio triggering until signal recovers.
- What happens when audio generation fails for one or more callout points? System generates the drive with available callouts and logs errors; drive still proceeds with partial narration rather than failing completely.
- What happens when the user navigates away from the drive page, closes the tab, or refreshes? Location tracking stops, audio pauses, and the entire Drive Pack is lost. User must regenerate the drive from the home screen to resume (ephemeral session-only storage).
- What happens when route generation takes longer than expected? Loading indicator remains visible; after reasonable timeout (e.g., 30 seconds), show option to cancel and try again.
- What happens when iOS browser prevents audio autoplay? System requires explicit user action (e.g., "Start Drive" button) to initiate audio playback, satisfying browser autoplay policies.
- What happens when the user goes off-route? System continues tracking position but audio may not trigger correctly; no re-routing in MVP (user must get back on route manually).
- What happens when multiple callouts are very close together? Minimum gap time (60 seconds) ensures only one callout triggers, prioritizing the first reached.
- What happens when audio narration text is too long? Text-to-speech generation time is capped; narrations are designed to be 15-25 seconds for consistent experience.
- What happens when there are no interesting features along a route segment? Gaps in narration are acceptable and expected; the system does not generate filler content when no relevant geographic features are present. The selection algorithm balances avoiding excessive dead air (by considering a range of feature types) with maintaining quality (only narrating truly notable features).

## Requirements *(mandatory)*

### Functional Requirements

#### Drive Planning & Generation

- **FR-001**: Users MUST be able to enter a text origin location (starting point of their trip)
- **FR-002**: Users MUST be able to enter a text destination location (ending point of their trip)
- **FR-003**: System MUST validate that both origin and destination are provided before allowing drive generation
- **FR-004**: System MUST display a loading state while the drive is being generated
- **FR-005**: System MUST retrieve a driving route between origin and destination
- **FR-006**: System MUST automatically identify candidate locations along the route for audio narration using hierarchical geographic relevance (street → neighborhood → town → city → state level), prioritizing quality over quantity by selecting only the most notable/interesting features (city boundaries, points of interest, geographic landmarks) without enforcing minimum or maximum callout counts. Balance avoiding excessive dead air while accepting gaps when no interesting features exist.
- **FR-007**: System MUST generate natural-sounding narration text for each identified callout location (15-25 second duration when spoken) using an informative companion tone that is friendly and conversational but factual, like a knowledgeable passenger sharing interesting information
- **FR-008**: System MUST convert narration text into audio files before the drive begins
- **FR-009**: System MUST package route data, turn-by-turn steps, callout locations, narration text, and audio references into a complete "Drive Pack"
- **FR-010**: Upon successful drive generation, system MUST navigate user to the drive screen with the complete Drive Pack ready
- **FR-011**: Drive Pack MUST be ephemeral and exist only for the duration of the browser session (lost on page close, refresh, or navigation away)

#### Map Display & Visualization

- **FR-012**: System MUST display an interactive map showing the complete route polyline
- **FR-013**: System MUST display a marker indicating the user's current position on the map
- **FR-014**: Map MUST be sized appropriately for mobile phone screens (responsive fullscreen layout)
- **FR-015**: Map MUST update the position marker in real-time as the user moves

#### Location Tracking

- **FR-016**: System MUST request location permission from the user's browser when entering the drive screen
- **FR-017**: System MUST continuously track the user's position while on the drive screen (foreground tracking only)
- **FR-018**: System MUST calculate the user's distance along the route based on their current GPS position
- **FR-019**: System MUST handle location permission denial gracefully with clear user messaging
- **FR-020**: System MUST handle location accuracy limitations (GPS drift, signal loss)

#### Audio Narration Triggering

- **FR-021**: System MUST automatically trigger audio playback when the user enters the geographic range of a callout point
- **FR-022**: Each callout MUST have a defined trigger range (e.g., within 150 meters of the callout location)
- **FR-023**: System MUST enforce a minimum time gap between audio callouts (e.g., 60 seconds) to prevent overwhelming the user
- **FR-024**: System MUST NOT interrupt currently playing audio with new callouts
- **FR-025**: System MUST track which callouts have already been played to avoid repetition
- **FR-026**: System MUST allow only one callout to trigger per position update even if multiple are in range

#### Audio Playback Control

- **FR-027**: System MUST begin audio playback only after explicit user interaction (e.g., tapping "Start Drive") to comply with mobile browser autoplay policies
- **FR-028**: Users MUST be able to pause and resume audio playback manually
- **FR-029**: System MUST display which callout is currently playing (text description)
- **FR-030**: System MUST display the current playback state (playing, paused, ready)
- **FR-031**: Audio MUST play through the device's standard audio output (speakers or connected audio)

#### Navigation Instructions

- **FR-032**: System MUST display the current turn-by-turn instruction at the top of the drive screen
- **FR-033**: Instructions MUST update automatically as the user progresses through route steps
- **FR-034**: Instructions MUST show remaining distance for the current step (e.g., "for 1.2 mi")

#### Error Handling

- **FR-035**: System MUST display clear error messages when drive generation fails (invalid locations, no route found, service unavailable, locations outside US/Canada)
- **FR-036**: System MUST handle network failures during drive generation gracefully
- **FR-037**: System MUST allow users to retry drive generation after errors
- **FR-038**: System MUST continue functioning with partial callouts if some narration generation fails (degrade gracefully rather than fail completely)

#### Mobile Constraints

- **FR-039**: Application MUST function in mobile web browsers (Android Chrome, iOS Safari)
- **FR-040**: Application MUST work only when in the foreground (no background location tracking or audio playback)
- **FR-041**: Application MUST guide users to disable screen auto-lock for optimal experience during drives

### Key Entities

- **Drive Pack**: A complete ephemeral bundle of data for one trip, including the route polyline, turn-by-turn steps, callout locations with associated narration text and audio, and triggering rules (timing, range). Exists only for the browser session duration and is lost on page close, refresh, or navigation away.

- **Callout**: A geographic point along the route with associated contextual narration, including precise location (distance from route start), trigger range (radius), narrative text (what is spoken), audio reference (how to play it), and metadata (type: city entry, POI, destination)

- **Route Step**: A segment of the driving directions with start distance, end distance, and instruction text (e.g., "Turn right onto Main Street")

- **User Position**: Real-time geographic state including latitude/longitude coordinates, calculated distance along the planned route, and timestamp

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can generate a complete drive with route and audio narration in under 45 seconds for typical routes (example: 10-30 mile trips may result in 3-5 callouts depending on feature density; actual count varies based on route characteristics)

- **SC-002**: Audio callouts trigger within 5 seconds of the user entering the geographic trigger range (assuming active GPS signal)

- **SC-003**: Position marker updates on the map at least once every 3 seconds during active driving

- **SC-004**: Drive generation succeeds for 95% of valid origin/destination pairs within the United States and Canada

- **SC-005**: Audio narration is clear and understandable, with natural conversational speech patterns appropriate for a friendly companion tone (measured by test user feedback: "can you understand the narration easily?" and "does it sound like a knowledgeable friend?")

- **SC-006**: The application functions correctly on both Android Chrome and iOS Safari mobile browsers (tested on devices from the past 3 years)

- **SC-007**: 90% of test users successfully complete their first drive from route planning through navigation with audio playback without assistance

- **SC-008**: The application responds to user interactions (button taps, form submissions) within 200ms under normal network conditions

- **SC-009**: Map rendering and position updates feel smooth with no visible lag during driving (60 FPS target for animations)

- **SC-010**: Users can hear audio narration clearly over typical road noise when phone volume is at 70% or higher

- **SC-011**: No more than one audio callout triggers within any 60-second period, ensuring comfortable pacing

- **SC-012**: The entire drive generation and navigation flow completes without crashes or requiring page reload for 95% of drives

## Assumptions

- Users have active internet connectivity throughout route planning and drive generation (offline mode not supported in MVP)
- Users are driving in areas with reasonable GPS signal quality (not deep urban canyons or remote areas with poor satellite visibility)
- Users have granted browser permissions for geolocation
- Routes are within the United States or Canada (international routing not supported in MVP)
- Use cases range from long road trips to local town exploration; route distances vary from short local drives to extended journeys
- Callout density naturally varies based on route characteristics and available interesting features
- Audio narration content is appropriate and family-friendly with an informative companion tone (friendly, conversational, factual)
- Users understand this is a foreground-only app and must keep screen active during drives
- Users are passengers or safely parked when interacting with the app interface (safety disclaimer assumed)
- Device has sufficient battery for the duration of the planned drive
- Audio playback is through device speakers or user's connected audio system (app does not manage Bluetooth connections)

## Out of Scope for MVP

The following capabilities are explicitly excluded from this initial version:

- Background location tracking or audio playback when app is not in foreground
- Offline functionality or downloaded maps/audio
- Route re-calculation if user goes off-course
- User accounts, authentication, or profile management
- Saving or bookmarking favorite routes
- Sharing routes with other users
- Custom callout creation or editing by users
- Multiple voice options for narration
- Language selection or internationalization
- Turn-by-turn voice navigation instructions (focus is on storytelling, not navigation)
- Integration with car displays or CarPlay/Android Auto
- Audio callout prioritization or user preferences (e.g., "skip city entries, only tell me about landmarks")
- Historical trip logs or analytics
- Multi-stop routes or waypoints
- Alternative route options or traffic-aware routing
- Battery optimization or power management features
- Background music or filler audio during narration gaps
