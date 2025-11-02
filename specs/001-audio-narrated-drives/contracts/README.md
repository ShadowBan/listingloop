# API Contracts: Audio-Narrated Driving Experience

This directory contains JSON Schema-style contract definitions for all API endpoints in the audio-narrated driving experience feature.

## Endpoints

### 1. POST /api/drivepack
**File**: [api-drivepack.json](./api-drivepack.json)

**Purpose**: Orchestrate the complete drive generation process including route retrieval, callout selection, narration generation, and audio synthesis.

**Flow**:
1. Accepts origin and destination
2. Calls Google Directions API for route
3. Decodes polyline and selects callout locations
4. For each callout: calls `/api/narrate` then `/api/voice`
5. Returns complete Drive Pack with all audio pre-generated

**Typical Usage**:
```javascript
const response = await fetch('/api/drivepack', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    origin: 'Bothell, WA',
    destination: 'Lake Forest Park, WA'
  })
});

const drivePack = await response.json();
// Navigate to /drive/{drivePack.id} with the returned data
```

---

### 2. POST /api/narrate
**File**: [api-narrate.json](./api-narrate.json)

**Purpose**: Generate natural-sounding narration text for a specific location using OpenAI.

**Flow**:
1. Accepts location metadata (kind, name, context)
2. Constructs prompt for OpenAI with tone guidelines
3. Generates 15-25 second narration script
4. Returns formatted text

**Typical Usage** (internal, called by `/api/drivepack`):
```javascript
const response = await fetch('/api/narrate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    kind: 'city-entry',
    name: 'Kenmore',
    context: {
      near_lake: true,
      incorporated: 1998
    }
  })
});

const { text } = await response.json();
// Use text for TTS generation
```

---

### 3. POST /api/voice (Generate) + GET /api/voice (Stream)
**File**: [api-voice.json](./api-voice.json)

**Purpose**: Convert narration text to speech using ElevenLabs and stream audio files.

**Flow (POST)**:
1. Accepts callout ID and narration text
2. Calls ElevenLabs TTS API
3. Caches MP3 buffer in memory
4. Returns URL for streaming

**Flow (GET)**:
1. Accepts callout ID as query parameter
2. Retrieves MP3 buffer from cache
3. Streams audio with proper headers

**Typical Usage**:

**POST** (internal, called by `/api/drivepack`):
```javascript
const response = await fetch('/api/voice', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    id: 'callout_1',
    text: 'We\'re entering Kenmore...'
  })
});

const { audioUrl } = await response.json();
// Store audioUrl in callout object
```

**GET** (client-side, in `<audio>` element):
```html
<audio src="/api/voice?id=callout_1" />
```

---

## Contract Testing

All endpoints should have contract tests to validate:

1. **Request Validation**:
   - Required fields are enforced
   - Data types match schema
   - Invalid inputs return 400 errors

2. **Response Schema**:
   - Success responses match 200 schema
   - Error responses match documented error codes
   - All required fields are present

3. **Integration Behavior**:
   - External service failures handled gracefully
   - Timeouts return appropriate errors
   - Partial failures degrade gracefully (e.g., some callouts fail but drive still generates)

Example test structure:
```javascript
import { describe, it, expect } from 'vitest';

describe('POST /api/drivepack', () => {
  it('returns valid Drive Pack for valid origin/destination', async () => {
    const response = await POST('/api/drivepack', {
      origin: 'Bothell, WA',
      destination: 'Lake Forest Park, WA'
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchSchema(drivePackSchema);
    expect(response.body.steps.length).toBeGreaterThan(0);
  });

  it('returns 400 for missing origin', async () => {
    const response = await POST('/api/drivepack', {
      destination: 'Lake Forest Park, WA'
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  });
});
```

---

## Error Handling Standards

All endpoints follow consistent error response format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "User-friendly error message",
    "details": "Optional debug information (omit in production)"
  }
}
```

### Error Codes

| Code | HTTP Status | Description | User Action |
|------|-------------|-------------|-------------|
| `INVALID_INPUT` | 400 | Missing or malformed request data | Check input and retry |
| `NO_ROUTE` | 404 | Cannot find route between locations | Try different locations |
| `REGION_UNSUPPORTED` | 422 | Locations outside US/Canada | Use locations within supported regions |
| `GENERATION_TIMEOUT` | 504 | Drive generation exceeded time limit | Try shorter route |
| `SERVICE_UNAVAILABLE` | 500 | External API failure | Retry later |
| `AI_SERVICE_ERROR` | 500 | OpenAI API failure | Retry or skip callout |
| `TTS_SERVICE_ERROR` | 500 | ElevenLabs API failure | Retry or skip callout |
| `AUDIO_NOT_FOUND` | 404 | Audio not in cache (session expired) | Regenerate drive |

---

## Rate Limiting (Future Consideration)

For production deployment, consider:

- Limit drive generation requests per IP (e.g., 10/hour)
- Implement exponential backoff for external API calls
- Cache common routes to reduce API costs
- Monitor quota usage for Google, OpenAI, ElevenLabs APIs

---

## Version History

- **v1.0** (2025-11-01): Initial API contracts for MVP
  - POST /api/drivepack
  - POST /api/narrate
  - POST /api/voice
  - GET /api/voice
