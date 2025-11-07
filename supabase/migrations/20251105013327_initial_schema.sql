-- roadtripper App Initial Schema
-- This migration creates all core tables for the application

-- Enable PostGIS for geographic data (lat/lng points)
CREATE EXTENSION IF NOT EXISTS postgis;

-------------------------------------------------------
-- 1. USER PROFILES TABLE
-------------------------------------------------------
-- Extends Supabase Auth users with app-specific data
CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
  api_quota_remaining INTEGER NOT NULL DEFAULT 5, -- Free tier: 5 drives/month
  stripe_customer_id TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX idx_user_profiles_stripe ON user_profiles(stripe_customer_id);

-- Enable Row Level Security
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only read/update their own profile
CREATE POLICY "Users can read own profile"
  ON public.user_profiles
  FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.user_profiles
  FOR UPDATE
  USING (auth.uid() = id);

-- Trigger to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, display_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'display_name');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-------------------------------------------------------
-- 2. DRIVES TABLE
-------------------------------------------------------
-- Stores generated road trip drives
CREATE TABLE public.drives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  themes TEXT[] DEFAULT '{}', -- Array: ['food', 'history', 'nature']

  -- Google Maps route data (stored as JSONB for flexibility)
  route_data JSONB,

  -- Generated callouts with narration and audio
  callouts JSONB[] DEFAULT '{}',

  -- Drive status
  status TEXT NOT NULL DEFAULT 'generating' CHECK (status IN ('generating', 'ready', 'failed', 'deleted')),
  error_message TEXT,

  -- Metadata
  total_distance_meters INTEGER,
  estimated_duration_seconds INTEGER,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance
CREATE INDEX idx_drives_user_id ON drives(user_id);
CREATE INDEX idx_drives_status ON drives(status);
CREATE INDEX idx_drives_created_at ON drives(created_at DESC);
CREATE INDEX idx_drives_last_accessed ON drives(last_accessed DESC);

-- GIN index for JSONB queries (if we need to search inside route_data)
CREATE INDEX idx_drives_route_data ON drives USING GIN (route_data);

-- Enable Row Level Security
ALTER TABLE public.drives ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can read own drives"
  ON public.drives
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own drives"
  ON public.drives
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own drives"
  ON public.drives
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own drives"
  ON public.drives
  FOR DELETE
  USING (auth.uid() = user_id);

-------------------------------------------------------
-- 3. AUDIO CACHE TABLE
-------------------------------------------------------
-- Caches generated TTS audio to avoid regenerating identical content
CREATE TABLE public.audio_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Content hash (SHA-256 of narration text + voice settings)
  content_hash TEXT NOT NULL UNIQUE,

  -- Storage path in Supabase Storage bucket
  storage_path TEXT NOT NULL,

  -- Audio metadata
  format TEXT NOT NULL DEFAULT 'mp3', -- 'mp3', 'opus', 'wav'
  duration_seconds NUMERIC(10, 2),
  file_size_bytes INTEGER,

  -- Provider info
  provider TEXT NOT NULL, -- 'google-tts', 'elevenlabs', 'azure'
  voice_id TEXT, -- Voice identifier used

  -- Usage tracking
  access_count INTEGER DEFAULT 0,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_audio_cache_content_hash ON audio_cache(content_hash);
CREATE INDEX idx_audio_cache_last_accessed ON audio_cache(last_accessed DESC);

-- No RLS needed - cache is shared across all users
-- But we could add policies if we want user-specific caching

-------------------------------------------------------
-- 4. ENRICHMENT CACHE TABLE
-------------------------------------------------------
-- Caches Wikipedia and Google Places API results
CREATE TABLE public.enrichment_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Location identification
  location_name TEXT NOT NULL,
  location_coords GEOGRAPHY(POINT), -- PostGIS point for lat/lng

  -- Theme identifiers
  theme_ids TEXT[] DEFAULT '{}',

  -- Cached data (JSONB for flexibility)
  wikipedia_data JSONB,
  places_data JSONB,

  -- Cache metadata
  cache_key TEXT NOT NULL UNIQUE, -- Hash of location + themes

  -- Timestamps
  cached_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '30 days')
);

-- Indexes
CREATE INDEX idx_enrichment_cache_key ON enrichment_cache(cache_key);
CREATE INDEX idx_enrichment_cache_expires ON enrichment_cache(expires_at);
CREATE INDEX idx_enrichment_coords ON enrichment_cache USING GIST (location_coords);

-- No RLS - enrichment cache is shared

-------------------------------------------------------
-- 5. USAGE TRACKING TABLE (for billing/quotas)
-------------------------------------------------------
CREATE TABLE public.usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,

  -- What action was performed
  action_type TEXT NOT NULL, -- 'drive_generated', 'audio_generated', 'api_call'

  -- Resource usage
  api_calls_made INTEGER DEFAULT 0,
  tts_characters_used INTEGER DEFAULT 0,

  -- Costs (in cents, for tracking)
  estimated_cost_cents INTEGER DEFAULT 0,

  -- Metadata
  metadata JSONB DEFAULT '{}',

  -- Timestamp
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_usage_logs_user_id ON usage_logs(user_id);
CREATE INDEX idx_usage_logs_created_at ON usage_logs(created_at DESC);
CREATE INDEX idx_usage_logs_action_type ON usage_logs(action_type);

-- Enable RLS
ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;

-- Users can read their own usage logs
CREATE POLICY "Users can read own usage logs"
  ON public.usage_logs
  FOR SELECT
  USING (auth.uid() = user_id);

-------------------------------------------------------
-- 6. UTILITY FUNCTIONS
-------------------------------------------------------

-- Function to update 'updated_at' timestamp automatically
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply update trigger to user_profiles
CREATE TRIGGER update_user_profiles_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function to clean up expired cache entries
CREATE OR REPLACE FUNCTION cleanup_expired_cache()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM enrichment_cache
  WHERE expires_at < NOW();

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Function to update last_accessed timestamp
CREATE OR REPLACE FUNCTION update_last_accessed()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_accessed = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to drives table
CREATE TRIGGER update_drives_last_accessed
  BEFORE UPDATE ON drives
  FOR EACH ROW
  WHEN (OLD.last_accessed IS DISTINCT FROM NEW.last_accessed)
  EXECUTE FUNCTION update_last_accessed();

-------------------------------------------------------
-- 7. INITIAL DATA / SEED
-------------------------------------------------------
-- You can add seed data here if needed
-- For example, default subscription tiers, etc.

-------------------------------------------------------
-- COMMENTS FOR DOCUMENTATION
-------------------------------------------------------
COMMENT ON TABLE public.user_profiles IS 'Extended user profile data for app features';
COMMENT ON TABLE public.drives IS 'Generated road trip drives with routes and narrations';
COMMENT ON TABLE public.audio_cache IS 'Cache for generated TTS audio files';
COMMENT ON TABLE public.enrichment_cache IS 'Cache for Wikipedia and Google Places API results';
COMMENT ON TABLE public.usage_logs IS 'Tracks API usage for billing and quota management';
