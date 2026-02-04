-- Supabase Database Schema for Hook Testing Platform
-- Run this in your Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Businesses table
CREATE TABLE IF NOT EXISTS businesses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    target_audience TEXT NOT NULL,
    location TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Hooks table
CREATE TABLE IF NOT EXISTS hooks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    hook_text TEXT NOT NULL,
    display_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Static Ads table (for image ad testing)
CREATE TABLE IF NOT EXISTS static_ads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    image_name TEXT NOT NULL,
    description TEXT,
    display_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ad Votes table (separate from hook votes)
CREATE TABLE IF NOT EXISTS ad_votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    persona_id UUID NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    ad_id UUID NOT NULL REFERENCES static_ads(id) ON DELETE CASCADE,
    score DECIMAL(4,2) NOT NULL CHECK (score >= 0 AND score <= 10),
    reasoning TEXT NOT NULL,
    suggestions TEXT,
    dimensions JSONB DEFAULT '{}',
    critiques JSONB DEFAULT '[]',
    visual_analysis TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(persona_id, ad_id)
);

-- Scoring cycles table
CREATE TABLE IF NOT EXISTS scoring_cycles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'generating', 'scoring', 'completed', 'failed')),
    target_personas INTEGER NOT NULL DEFAULT 100,
    completed_personas INTEGER DEFAULT 0,
    started_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Personas table
CREATE TABLE IF NOT EXISTS personas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cycle_id UUID NOT NULL REFERENCES scoring_cycles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    occupation TEXT NOT NULL,
    income_level TEXT NOT NULL,
    education TEXT NOT NULL,
    location TEXT NOT NULL,
    interests JSONB DEFAULT '[]',
    pain_points JSONB DEFAULT '[]',
    buying_behaviors JSONB DEFAULT '[]',
    personality_summary TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Votes table
CREATE TABLE IF NOT EXISTS votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    persona_id UUID NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    hook_id UUID NOT NULL REFERENCES hooks(id) ON DELETE CASCADE,
    score DECIMAL(4,2) NOT NULL CHECK (score >= 0 AND score <= 10),
    reasoning TEXT NOT NULL,
    suggestions TEXT,
    dimensions JSONB DEFAULT '{}',
    critiques JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(persona_id, hook_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_hooks_business ON hooks(business_id);
CREATE INDEX IF NOT EXISTS idx_cycles_business ON scoring_cycles(business_id);
CREATE INDEX IF NOT EXISTS idx_personas_cycle ON personas(cycle_id);
CREATE INDEX IF NOT EXISTS idx_votes_persona ON votes(persona_id);
CREATE INDEX IF NOT EXISTS idx_votes_hook ON votes(hook_id);

-- Row Level Security (optional, enable if needed)
-- ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE hooks ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE scoring_cycles ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE personas ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
