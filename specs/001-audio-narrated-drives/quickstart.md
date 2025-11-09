# Quickstart Guide: Audio-Narrated Driving Experience

**Feature**: 001-audio-narrated-drives
**Version**: MVP 1.0
**Date**: 2025-11-01

---

## Prerequisites

Before you begin, ensure you have:

1. **Node.js**: Version 18+ installed

   ```bash
   node --version  # Should be v18.0.0 or higher
   ```

2. **npm or pnpm**: Package manager installed

   ```bash
   npm --version   # or pnpm --version
   ```

3. **API Keys**: You'll need accounts and API keys for:

   - **Google Maps Platform**
     - Maps JavaScript API (for frontend)
     - Directions API (for backend)
     - Sign up: https://console.cloud.google.com/
   - **OpenAI API**
     - Sign up: https://platform.openai.com/
   - **ElevenLabs API**
     - Sign up: https://elevenlabs.io/

4. **Modern Browser**: Android Chrome or iOS Safari for testing mobile web app

---

## Setup Steps

### 1. Install Dependencies

From the repository root:

```bash
npm install
# or
pnpm install
```

This will install:

- SvelteKit
- Tailwind CSS
- Vitest
- Google Maps API client libraries
- Other dependencies

### 2. Configure API Keys

Create a `.env` file in the repository root:

```bash
cp .env.example .env
```

Edit `.env` and add your API keys:

```env
# Google Maps Platform
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_frontend_key_here

# OpenAI
OPENAI_API_KEY=your_openai_api_key_here

# ElevenLabs
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM  # Rachel voice (or choose another)
```

**Important Security Notes**:

- NEVER commit `.env` to version control
- Restrict your Google Maps API keys by HTTP referrer (frontend) and IP address (backend)
- Set spending limits on all API services to avoid unexpected charges

### 3. Configure Google Maps API Keys

For the **frontend key** (`PUBLIC_GOOGLE_MAPS_API_KEY`):

1. Go to Google Cloud Console → APIs & Services → Credentials
2. Edit your API key
3. Under "Application restrictions", select "HTTP referrers"
4. Add: `http://localhost:5173/*` (for development)
5. Add: `https://your-production-domain.com/*` (for production)

For the **backend key** (`GOOGLE_MAPS_API_KEY`):

1. Create a separate API key
2. Under "Application restrictions", select "IP addresses"
3. Add your server's IP address
4. This key should NEVER be exposed to the frontend

### 4. Enable Required Google Maps APIs

In Google Cloud Console, enable these APIs:

- Maps JavaScript API
- Directions API
- (Optional) Places API (for autocomplete in future iterations)

---

## Running the Application

### Development Server

Start the SvelteKit development server:

```bash
npm run dev
# or
pnpm dev
```

The app will be available at:

- **Desktop**: http://localhost:5173
- **Mobile**: http://YOUR_LOCAL_IP:5173 (e.g., http://192.168.1.100:5173)

To access from your phone:

1. Ensure your phone and computer are on the same Wi-Fi network
2. Find your computer's local IP address:
   ```bash
   # On Mac/Linux:
   ifconfig | grep "inet "
   # On Windows:
   ipconfig
   ```
3. Navigate to `http://YOUR_IP:5173` in your phone's browser

### Production Build

Build for production:

```bash
npm run build
npm run preview
```

---

## Testing

### Run Unit Tests

```bash
npm run test
# or for watch mode:
npm run test:watch
```

Tests are located in `tests/unit/`:

- `geo.test.js` - Polyline decoding, distance calculations
- `triggerEngine.test.js` - Audio trigger logic

### Run Integration Tests

```bash
npm run test:integration
```

Tests API endpoints with mocked external services.

### Manual Testing Checklist

Use the test scenarios from `spec.md`:

**Test Route 1: Short Local Drive**

- Origin: `Bothell, WA`
- Destination: `Lake Forest Park, WA`
- Expected: 2-4 callouts, ~10 minute drive

**Test Route 2: Longer Drive**

- Origin: `Seattle, WA`
- Destination: `Bellingham, WA`
- Expected: 5-8 callouts, ~90 minute drive

**Test Edge Cases**:

1. Deny location permission → Should show clear error message
2. Enter invalid location → Should show error and allow retry
3. Close tab mid-drive → Drive Pack should be lost (ephemeral)
4. Refresh page → Should return to home screen
5. iOS Safari → "Start Drive" button required before audio plays

---

## Project Structure

```
listingloop/
├── src/
│   ├── routes/
│   │   ├── +page.svelte              # Home: Enter origin/destination
│   │   ├── drive/[id]/+page.svelte   # Drive screen: Map + audio
│   │   └── api/
│   │       ├── drivepack/+server.js  # Generate drive
│   │       ├── narrate/+server.js    # OpenAI narration
│   │       └── voice/+server.js      # ElevenLabs TTS
│   ├── lib/
│   │   ├── googleMap.js              # Map initialization
│   │   ├── geo.js                    # Polyline & distance utils
│   │   ├── triggerEngine.js          # Audio trigger logic
│   │   └── audioPlayer.js            # Audio playback
│   └── app.css                       # Tailwind imports
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── specs/001-audio-narrated-drives/  # This feature's specs
└── .env                              # API keys (not committed)
```

---

## Usage Flow

### 1. Plan a Drive

1. Navigate to http://localhost:5173
2. Enter origin (e.g., "Bothell, WA")
3. Enter destination (e.g., "Lake Forest Park, WA")
4. Click "Generate drive"
5. Wait for loading indicator (10-45 seconds)

**What happens**:

- Backend calls Google Directions API for route
- Selects 3-5 callout locations along the route
- Generates narration text for each with OpenAI
- Converts text to audio with ElevenLabs
- Returns complete Drive Pack

### 2. Start the Drive

1. You're automatically navigated to the drive screen
2. Grant location permission when prompted
3. Click "Start Drive" to unlock audio (required on iOS)
4. Begin driving or simulate movement

**What you'll see**:

- Google Map with your route polyline
- Your current position marker (blue dot)
- Current turn-by-turn instruction at top
- "Now playing" panel at bottom

### 3. During the Drive

**Audio Triggering**:

- Audio automatically plays when you enter a callout's trigger range (150m)
- Minimum 60 seconds between callouts
- No interruptions - current audio finishes before next triggers

**Position Updates**:

- Your position updates every 1-3 seconds
- Instruction panel shows current navigation step
- Map centers on your position

**Controls**:

- Play/Pause button to manually control audio
- No other controls needed (auto-triggered)

---

## Troubleshooting

### "API key not valid" error

**Solution**: Check that:

1. `.env` file exists and has valid keys
2. Google Maps API keys are properly restricted
3. Required Google APIs are enabled in Cloud Console
4. You've restarted the dev server after editing `.env`

### Location permission denied

**Solution**:

- **Desktop**: Click the location icon in browser address bar → Allow
- **Mobile**: Go to browser settings → Site permissions → Allow location
- **iOS Safari**: Settings → Safari → Location → While Using the App

### Audio doesn't play on iOS

**Solution**:

- iOS requires user gesture before audio can play
- Ensure you click "Start Drive" button before beginning
- This unlocks the audio context for automatic playback

### Drive generation times out

**Causes**:

- Very long routes with many callouts
- External API rate limits
- Slow network connection

**Solutions**:

- Try a shorter route
- Check API quota limits in respective consoles
- Wait a few minutes and retry

### "Audio not found" error during drive

**Cause**: Server restarted during drive (audio cache lost)

**Solution**: Return to home screen and regenerate the drive

### Position marker doesn't move

**Causes**:

- Poor GPS signal (indoors, urban canyon)
- Browser not updating position
- Location permission revoked

**Solutions**:

- Move to area with clear sky view
- Refresh page and re-grant location permission
- Check browser console for geolocation errors

---

## Development Tips

### Testing Without Driving

Use browser developer tools to simulate movement:

**Chrome DevTools**:

1. Open DevTools (F12)
2. Press `Ctrl+Shift+P` (Windows) or `Cmd+Shift+P` (Mac)
3. Type "sensors"
4. Select "Sensors" tab
5. Choose a location or click "Custom location"
6. Manually update lat/lng to simulate movement along your route

**Firefox**:

1. Open DevTools
2. Press `Shift+F2` for command line
3. Type `geo` and use presets or custom coordinates

### Debugging API Calls

Add logging to API endpoints:

```javascript
// In +server.js
console.log("Request:", await request.json());
console.log("Response:", result);
```

### Monitoring External API Costs

Check usage in:

- **Google Cloud Console**: APIs & Services → Dashboard
- **OpenAI**: https://platform.openai.com/usage
- **ElevenLabs**: Dashboard → Usage

Set up billing alerts to avoid unexpected charges.

---

## Environment Variables Reference

| Variable                     | Purpose                   | Example       | Required |
| ---------------------------- | ------------------------- | ------------- | -------- |
| `GOOGLE_MAPS_API_KEY`        | Backend Directions API    | `AIza...`     | Yes      |
| `PUBLIC_GOOGLE_MAPS_API_KEY` | Frontend Maps JS API      | `AIza...`     | Yes      |
| `OPENAI_API_KEY`             | Narration text generation | `sk-proj-...` | Yes      |
| `ELEVENLABS_API_KEY`         | Text-to-speech            | `abc123...`   | Yes      |
| `ELEVENLABS_VOICE_ID`        | Voice selection           | `21m00Tcm...` | Yes      |

**Note**: `PUBLIC_*` variables are exposed to the client in SvelteKit.

---

## Next Steps

Once you have the app running:

1. **Explore the codebase**:

   - Review `src/lib/geo.js` for geometric calculations
   - Study `src/lib/triggerEngine.js` for audio trigger logic
   - Examine API endpoints in `src/routes/api/`

2. **Run tests**:

   - Execute unit tests: `npm run test`
   - Review test coverage: `npm run test:coverage`

3. **Customize**:

   - Adjust callout trigger range in `data-model.md`
   - Modify narration tone in OpenAI prompts
   - Change minimum gap time between callouts

4. **Deploy**:
   - Review deployment options in `research.md`
   - Consider Vercel, Netlify, or Cloudflare Pages for SvelteKit apps

---

## Getting Help

- **Issues**: Report bugs at https://github.com/your-repo/issues
- **Documentation**: Review `spec.md`, `research.md`, `data-model.md`
- **API References**:
  - [SvelteKit Docs](https://kit.svelte.dev/docs)
  - [Google Maps API](https://developers.google.com/maps/documentation)
  - [OpenAI API](https://platform.openai.com/docs)
  - [ElevenLabs API](https://docs.elevenlabs.io/)

---

**Happy Road Tripping! 🚗🎙️**
