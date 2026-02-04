-- Hook Patterns Table
-- Stores extracted patterns from all hooks for ML-like analysis

CREATE TABLE IF NOT EXISTS hook_patterns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hook_id UUID REFERENCES hooks(id) ON DELETE CASCADE,
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    hook_text TEXT NOT NULL,
    score DECIMAL(4,2) NOT NULL,
    
    -- Pattern Features
    structure TEXT NOT NULL CHECK (structure IN ('question', 'statement', 'command', 'story', 'shocking', 'comparison')),
    primary_emotion TEXT NOT NULL CHECK (primary_emotion IN ('fear', 'desire', 'curiosity', 'urgency', 'greed', 'pride', 'belonging', 'trust')),
    secondary_emotion TEXT,
    word_count INTEGER NOT NULL,
    has_number BOOLEAN DEFAULT false,
    has_timeframe BOOLEAN DEFAULT false,
    has_money_reference BOOLEAN DEFAULT false,
    has_question_mark BOOLEAN DEFAULT false,
    has_call_to_action BOOLEAN DEFAULT false,
    opening_type TEXT CHECK (opening_type IN ('you', 'what', 'how', 'why', 'stop', 'imagine', 'number', 'other')),
    power_words TEXT[] DEFAULT '{}',
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    iteration_number INTEGER DEFAULT 1,
    is_best_in_iteration BOOLEAN DEFAULT false
);

-- Pattern Effectiveness Scores
-- Aggregated statistics showing what patterns work best for each business

CREATE TABLE IF NOT EXISTS pattern_effectiveness (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    
    -- Pattern Type
    pattern_type TEXT NOT NULL CHECK (pattern_type IN ('structure', 'emotion', 'opening', 'feature')),
    pattern_value TEXT NOT NULL,
    
    -- Statistics
    total_uses INTEGER DEFAULT 0,
    average_score DECIMAL(4,2) DEFAULT 0,
    score_improvement DECIMAL(4,2) DEFAULT 0, -- Average improvement vs baseline
    best_score DECIMAL(4,2) DEFAULT 0,
    
    -- Sample hooks with this pattern (top 3)
    sample_hooks TEXT[] DEFAULT '{}',
    
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(business_id, pattern_type, pattern_value)
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_hook_patterns_business ON hook_patterns(business_id);
CREATE INDEX IF NOT EXISTS idx_hook_patterns_score ON hook_patterns(score DESC);
CREATE INDEX IF NOT EXISTS idx_pattern_effectiveness_business ON pattern_effectiveness(business_id);
CREATE INDEX IF NOT EXISTS idx_pattern_effectiveness_score ON pattern_effectiveness(average_score DESC);
