// TypeScript types for Hook Testing Platform

export interface Business {
    id: string;
    name: string;
    description: string;
    target_audience: string;
    location: string;
    metadata?: Record<string, unknown>;
    created_at: string;
}

export interface Hook {
    id: string;
    business_id: string;
    hook_text: string;
    display_order: number;
    created_at: string;
}

export interface ScoringCycle {
    id: string;
    business_id: string;
    status: 'pending' | 'generating' | 'scoring' | 'completed' | 'failed';
    target_personas: number;
    completed_personas: number;
    started_at: string;
    completed_at?: string;
}

export interface Persona {
    id: string;
    cycle_id: string;
    name: string;
    age: number;
    gender: string;
    occupation: string;
    income_level: string;
    education: string;
    location: string;
    interests: string[];
    pain_points: string[];
    buying_behaviors: string[];
    personality_summary: string;
    created_at: string;
}

export interface Vote {
    id: string;
    persona_id: string;
    hook_id: string;
    score: number;
    reasoning: string;
    suggestions: string;
    dimensions?: {
        uniqueness: number;
        clarity: number;
        emotional_impact: number;
        relevance: number;
        memorability: number;
        action_motivation: number;
    };
    critiques?: string[];
    created_at: string;
}

export interface PersonaWithVotes extends Persona {
    votes: Vote[];
}

export interface HookWithScores extends Hook {
    average_score: number;
    vote_count: number;
    votes: Vote[];
}

export interface CycleResults {
    cycle: ScoringCycle;
    personas: Persona[];
    hooks: HookWithScores[];
    total_votes: number;
}

// API Request/Response types
export interface CreateBusinessRequest {
    name: string;
    description: string;
    target_audience: string;
    location: string;
}

export interface CreateHooksRequest {
    business_id: string;
    hooks: string[];
}

export interface StartCycleRequest {
    business_id: string;
    target_personas: number;
}

export interface GeneratedPersona {
    name: string;
    age: number;
    gender: string;
    occupation: string;
    income_level: string;
    education: string;
    location: string;
    interests: string[];
    pain_points: string[];
    buying_behaviors: string[];
    personality_summary: string;
}

export interface ScoreResult {
    score: number;
    reasoning: string;
    suggestions: string;
    // New detailed scoring dimensions
    dimensions: {
        uniqueness: number;      // 0-10: How original/unique is this hook?
        clarity: number;         // 0-10: How clear is the message?
        emotional_impact: number;// 0-10: Does it trigger emotion?
        relevance: number;       // 0-10: Relevant to my needs?
        memorability: number;    // 0-10: Will I remember this?
        action_motivation: number;// 0-10: Does it motivate action?
    };
    critiques: string[];  // List of specific criticisms
}

// Static Ad types
export interface StaticAd {
    id: string;
    business_id: string;
    image_url: string;
    image_name: string;
    description?: string;
    display_order: number;
    created_at: string;
}

export interface AdVote {
    id: string;
    persona_id: string;
    ad_id: string;
    score: number;
    reasoning: string;
    suggestions: string;
    visual_analysis?: string;
    dimensions?: {
        uniqueness: number;
        clarity: number;
        emotional_impact: number;
        relevance: number;
        memorability: number;
        action_motivation: number;
        visual_appeal: number;
        brand_alignment: number;
    };
    critiques?: string[];
    created_at: string;
    persona?: Persona;
}

export interface StaticAdWithScores extends StaticAd {
    average_score: number;
    vote_count: number;
    votes: AdVote[];
}
