# **ListingLoop – Product Requirements Document**

---

## **1\. Product Overview**

**ListingLoop** transforms the home-tour experience into a guided, narrative journey.  
 Agents create a curated “drive” of listings for their clients. The app automatically pulls accurate MLS data, maps the route, and generates AI-narrated audio segments that play as the client drives between homes—introducing each property, highlighting nearby amenities, and telling the story of the surrounding community.

Rather than flipping between Zillow, Redfin, and navigation apps, ListingLoop gives clients one unified, hands-free experience that blends house details, local insight, and turn-by-turn context into a single intelligent companion.

**Vision Statement:**

To make touring homes as informative, engaging, and effortless as listening to a podcast—powered by real-time data, local insights, and AI narration.

## **2\. Problem Statement & Opportunity**

### **For agents**

Traditional showings rely on printed MLS sheets or hurried conversation while navigating traffic. Agents juggle directions, timing, and data—often missing opportunities to highlight neighborhood value or community fit.

### **For clients**

Buyers spend their tours fragmented across multiple apps—Google Maps for directions, Zillow for listings, Yelp for amenities—and lose the narrative of what makes each location special. The process feels mechanical rather than inspiring.

### **Opportunity**

ListingLoop uses AI and trusted data sources to automate storytelling.  
 Agents can focus on relationship-building while clients enjoy a personalized, hands-free experience. The same pipeline can later serve brokerages, relocation services, and even new-development tours.

## **3\. Goals & Success Metrics**

### **MVP Goals**

* Demonstrate end-to-end “drive generation” from a list of addresses.  
* Prove technical feasibility of combining **MLS data \+ OpenAI \+ Google TTS \+ Google Maps** in one seamless flow.  
* Deliver a working “Drive Page” that visually maps the route and plays location-triggered narration segments.

### **Success Metrics**

* Route generation and narration latency under 60 seconds for a 3-stop tour.  
* Audio segments play accurately within ±50 m of intended trigger zones.  
* At least 80% of MLS data fields (price, beds/baths, square footage, summary) displayed correctly.  
* Positive qualitative feedback from 3–5 agent test users (“adds value to showing experience”).

## **4\. Target Users & Scenarios**

### **Primary Users**

* **Real Estate Agents** – Create and share drives to enhance client tours.  
* **Home Buyers (Clients)** – Experience narrated drives using the shared page.

### **Scenarios**

1. **Agent-Guided Drive:**  
    The agent builds a drive for the afternoon’s showings and plays narration through the car speakers while driving clients between homes.

2. **Client Self-Guided Drive:**  
    The agent sends a shareable link; clients preview or follow the route independently, hearing narration as they drive.

## **5\. MVP Scope**

### **In Scope**

* Input multiple home addresses manually.  
* Generate driving route via Google Directions API.  
* Retrieve MLS data for each listing via RESO Web API or compatible public endpoints.  
* Generate narration text using OpenAI.  
* Generate speech using Google TTS.  
* Display interactive Drive Page: map, route, navigation instructions, property pins, and audio player.  
* Trigger playback based on GPS proximity.  
* Anonymous usage (no authentication).

### **Out of Scope**

* Agent or client accounts and authentication.  
* Analytics, lead capture, or CRM integration.  
* Offline caching or background playback.  
* Multi-language support.  
* MLS credential management and region-specific compliance (handled later).

## **6\. User Flow Overview**

**Drive Creation Flow**

1. User enters multiple property addresses.  
2. System validates and geocodes via Google Maps API.  
3. System retrieves MLS property data for each address.  
4. System builds route and generates narration scripts per segment:  
   * Tour introduction  
   * Per-home introductions  
   * Community callouts between stops  
5. Narration text is sent to Google TTS for audio generation.  
6. Resulting “Drive Pack” (map \+ metadata \+ audio URLs) is stored and shareable as a unique link.

**Drive Playback Flow**

1. Viewer opens shared Drive Page.  
2. Interactive map loads route and home pins.  
3. Viewer presses “Start Drive” → enables GPS tracking.  
4. As position updates, narration triggers automatically at defined route points.  
5. User can tap pins for property details (price, summary, photo, specs).  
6. Drive ends with optional summary narration (“End of your ListingLoop tour.”).

## **7\. Core Features**

### **7.1 Drive Creation**

* Multi-address input with “Add another stop” interaction.  
* Automatic route calculation via Google Directions API.  
* MLS data enrichment for each address (via RESO Web API or fallback to Zillow/Redfin).  
* Optional editable descriptions before narration generation.  
* “Generate Drive” button that triggers pipeline and returns Drive Page link.

### **7.2 Route Generation & Map Display**

* Google Maps JS API for visual route rendering.  
* Clickable pins showing property info.  
* Navigation summary sidebar showing order and total distance.

### **7.3 AI Narration Pipeline**

* **Step 1 – Script Generation:** OpenAI creates short (20-30 s) segments:  
  * Intro (“Welcome to today’s tour in Bellevue.”)  
  * Property summary (“This next home on 112th Avenue offers three bedrooms and a large backyard.”)  
  * Community callouts (“As you pass Lake Hills Park, you’ll notice one of the area’s best picnic spots.”)  
* **Step 2 – Speech Synthesis:** Google Cloud TTS converts each segment into MP3.  
* **Step 3 – Playback Packaging:** Audio URLs embedded in the Drive Pack JSON; triggers defined by map coordinates.

### **7.4 Drive Page (Client Experience)**

* Interactive Google Map showing route and pins.  
* “Start Drive” button enabling GPS tracking.  
* Audio player with play/pause and text transcript.  
* Property detail drawer with key MLS fields.  
* Works best in mobile Chrome or Safari (foreground).

## **8\. Technical Architecture**

### **Frontend**

* SvelteKit (JavaScript, no TypeScript).  
* TailwindCSS for styling.  
* Hosted on Vercel.  
* Uses Google Maps JS API for route visualization.

### **Backend**

* SvelteKit server routes as lightweight API layer:  
  * `/api/drivepack` – orchestrates generation.  
  * `/api/mls` – proxies MLS data lookup.  
  * `/api/narrate` – OpenAI text generation.  
  * `/api/tts` – Google Cloud TTS synthesis.  
* Deployed in same repo (serverless endpoints).

### **Data Flow**

1. Frontend submits route creation request.  
2. Backend builds route and gathers data.  
3. Narration text \+ audio generated and cached in memory or Supabase storage.  
4. Final JSON response returned to frontend to populate Drive Page.

*\[Diagram Placeholder: “End-to-End Data & Audio Generation Pipeline”\]*

## **9\. AI & Data Pipeline**

| Stage | Service | Description |
| ----- | ----- | ----- |
| Geocoding / Routing | Google Maps API | Converts addresses to coordinates and builds driving route. |
| Property Data | MLS (RESO Web API) | Retrieves listing data (price, beds, baths, sqft, remarks). |
| Contextual Data | Google Places / Wikipedia | Supplements with nearby points of interest, schools, parks. |
| Script Generation | OpenAI (GPT-4) | Converts structured data into concise spoken narration. |
| Text-to-Speech | Google Cloud TTS | Produces MP3 files for each narration segment. |
| Playback Engine | Browser \+ HTML5 Audio | Triggers playback as GPS enters segment radii. |

---

## **10\. Non-Goals / Future Enhancements**

* **Accounts & Authentication:** add agent logins, saved drives, team collaboration.  
* **Analytics:** track play events, segment completion, client engagement.  
* **Brand Customization:** brokerage theming, custom voices, white-label sharing.  
* **Offline Mode:** download audio and route for low-connectivity areas.  
* **Integration with CRMs:** automatic follow-up emails or embedded drive summaries.  
* **AI Personalization:** adapt tone or focus based on buyer preferences.

## **11\. Dependencies & Risks**

| Dependency | Risk | Mitigation |
| ----- | ----- | ----- |
| MLS / RESO API access | Regional licensing, data terms | Use general endpoints or sandbox keys until verified |
| Google Maps Platform | API quota and cost | Enable usage caps, optimize route frequency |
| OpenAI API | Latency or content inconsistency | Cache prompt templates, shorten token length |
| Google Cloud TTS | Network latency | Pre-generate audio before route starts |
| Browser GPS | Foreground only on iOS | Clear UI instruction: “Keep this page open during your drive.” |

## **12\. Next Steps & Roadmap**

**Phase 1 – MVP Development (4–6 weeks)**

* Implement DrivePack generation pipeline.  
* Integrate Google Maps, OpenAI, Google TTS.  
* Stub MLS integration with test data.  
* Functional Drive Page playback.

**Phase 2 – Data Integration (6–8 weeks)**

* Connect live MLS/RESO Web API.  
* Add property detail drawers and imagery.  
* Introduce simple Drive-sharing links.

**Phase 3 – Beta Program (2–4 weeks)**

* Test with 5–10 real agents.  
* Collect feedback on narration quality and MLS accuracy.  
* Prepare marketing assets and pricing model.

**Phase 4 – Commercialization (Q2 2026\)**

* Launch agent accounts, billing, and analytics.  
* Begin brokerage and MLS partnership outreach.

### **Summary Statement**

ListingLoop reimagines the real-estate showing as a guided experience. By merging accurate listing data with AI-generated local storytelling, it turns a series of addresses into a memorable journey—helping clients not only see houses but *feel* neighborhoods.

This MVP demonstrates that technology can bring clarity, efficiency, and delight to one of the most human experiences there is: finding a home.

