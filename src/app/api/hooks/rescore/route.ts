import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { scoreHookParallel } from '@/lib/nvidia';
import { GeneratedPersona } from '@/types';

export const maxDuration = 300;

interface RescoreRequest {
    hook_text: string;
    cycle_id: string;
}

export async function POST(request: NextRequest) {
    try {
        const body: RescoreRequest = await request.json();
        const { hook_text, cycle_id } = body;

        if (!hook_text || !cycle_id) {
            return NextResponse.json(
                { error: 'Hook text and cycle ID are required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Get the cycle and business info
        const { data: cycle, error: cycleError } = await supabase
            .from('scoring_cycles')
            .select('*, businesses(*)')
            .eq('id', cycle_id)
            .single();

        if (cycleError || !cycle) {
            return NextResponse.json(
                { error: 'Cycle not found' },
                { status: 404 }
            );
        }

        const businessId = cycle.business_id;

        // Get ALL cycles for this business
        const { data: allCycles, error: cyclesError } = await supabase
            .from('scoring_cycles')
            .select('id')
            .eq('business_id', businessId);

        if (cyclesError) {
            console.error('[RESCORE] Error fetching cycles:', cyclesError);
        }

        const cycleIds = allCycles?.map(c => c.id) || [cycle_id];

        // Get all personas from ALL cycles of this business
        const { data: allPersonas, error: personasError } = await supabase
            .from('personas')
            .select('*')
            .in('cycle_id', cycleIds);

        if (personasError || !allPersonas || allPersonas.length === 0) {
            return NextResponse.json(
                { error: 'No personas found for this business' },
                { status: 400 }
            );
        }

        const business = cycle.businesses;
        const businessLocation = business?.location?.toLowerCase() || '';
        const targetAudience = business?.target_audience?.toLowerCase() || '';
        const businessDescription = business?.description?.toLowerCase() || '';

        // Combine business keywords for interest matching
        const businessKeywords = `${targetAudience} ${businessDescription}`.split(/\s+/).filter(w => w.length > 3);

        // Score and filter personas for relevance
        const scoredPersonas = allPersonas.map(persona => {
            let relevanceScore = 0;
            const isCurrentCycle = persona.cycle_id === cycle_id;

            // Current cycle personas always get max score
            if (isCurrentCycle) {
                relevanceScore = 100;
            } else {
                // 1. Location match (30 points)
                if (persona.location?.toLowerCase().includes(businessLocation) ||
                    businessLocation.includes(persona.location?.toLowerCase() || '')) {
                    relevanceScore += 30;
                }

                // 2. Occupation relevance (25 points)
                const occupation = persona.occupation?.toLowerCase() || '';
                if (targetAudience.includes(occupation) || occupation.split(' ').some((w: string) => targetAudience.includes(w))) {
                    relevanceScore += 25;
                }

                // 3. Interest overlap (25 points)
                const personaInterests = (persona.interests || []) as string[];
                const interestOverlap = personaInterests.filter((interest: string) =>
                    businessKeywords.some(kw => interest.toLowerCase().includes(kw) || kw.includes(interest.toLowerCase()))
                );
                if (interestOverlap.length > 0) {
                    relevanceScore += Math.min(25, interestOverlap.length * 8);
                }

                // 4. Pain points match (20 points)
                const painPoints = (persona.pain_points || []) as string[];
                const painPointMatch = painPoints.some((pp: string) =>
                    businessKeywords.some(kw => pp.toLowerCase().includes(kw))
                );
                if (painPointMatch) {
                    relevanceScore += 20;
                }
            }

            return { persona, relevanceScore, isCurrentCycle };
        });

        // Keep all current cycle personas + top relevant ones from other cycles
        const currentCyclePersonas = scoredPersonas.filter(p => p.isCurrentCycle);
        const otherCyclePersonas = scoredPersonas
            .filter(p => !p.isCurrentCycle && p.relevanceScore >= 20) // Min 20 relevance to be included
            .sort((a, b) => b.relevanceScore - a.relevanceScore)
            .slice(0, 50); // Cap at 50 from other cycles

        const relevantPersonas = [...currentCyclePersonas, ...otherCyclePersonas].map(p => p.persona);

        console.log(`[RESCORE] Using ${relevantPersonas.length} relevant personas (${currentCyclePersonas.length} current + ${otherCyclePersonas.length} from other cycles)`);

        // Convert database personas to GeneratedPersona format
        const generatedPersonas: GeneratedPersona[] = relevantPersonas.map(persona => ({
            name: persona.name,
            age: persona.age,
            gender: persona.gender,
            occupation: persona.occupation,
            income_level: persona.income_level,
            education: persona.education,
            location: persona.location,
            interests: persona.interests || [],
            pain_points: persona.pain_points || [],
            buying_behaviors: persona.buying_behaviors || [],
            personality_summary: persona.personality_summary,
        }));

        // Score ALL personas in PARALLEL using 5 API keys
        const scoreResults = await scoreHookParallel(
            generatedPersonas,
            hook_text,
            business.name,
            business.description
        );

        // Combine results with persona info
        const scores = scoreResults.map((result, i) => ({
            persona_id: relevantPersonas[i].id,
            persona_name: relevantPersonas[i].name,
            occupation: relevantPersonas[i].occupation,
            score: result.score,
            reasoning: result.reasoning,
            suggestions: result.suggestions,
            dimensions: result.dimensions,
            critiques: result.critiques,
        }));

        // Calculate average score
        const averageScore = scores.length > 0
            ? scores.reduce((sum, s) => sum + s.score, 0) / scores.length
            : 0;

        // Calculate average dimensions
        const avgDimensions = scores.length > 0 ? {
            uniqueness: scores.reduce((sum, s) => sum + (s.dimensions?.uniqueness || 0), 0) / scores.length,
            clarity: scores.reduce((sum, s) => sum + (s.dimensions?.clarity || 0), 0) / scores.length,
            emotional_impact: scores.reduce((sum, s) => sum + (s.dimensions?.emotional_impact || 0), 0) / scores.length,
            relevance: scores.reduce((sum, s) => sum + (s.dimensions?.relevance || 0), 0) / scores.length,
            memorability: scores.reduce((sum, s) => sum + (s.dimensions?.memorability || 0), 0) / scores.length,
            action_motivation: scores.reduce((sum, s) => sum + (s.dimensions?.action_motivation || 0), 0) / scores.length,
        } : null;

        console.log(`[RESCORE] Complete! Average: ${averageScore.toFixed(2)}/10`);

        return NextResponse.json({
            hook_text,
            average_score: averageScore,
            average_dimensions: avgDimensions,
            total_scores: scores.length,
            scores: scores,
        });
    } catch (error) {
        console.error('[RESCORE] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
