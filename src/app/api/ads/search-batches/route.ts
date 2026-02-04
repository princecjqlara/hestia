import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { keywords = [] } = body;

        if (!keywords || keywords.length === 0) {
            return NextResponse.json(
                { error: 'keywords are required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();
        const searchTerms = keywords.map((k: string) => k.toLowerCase().trim());

        console.log('[BATCH SEARCH] Searching personas by keywords:', searchTerms);

        // Get ALL personas with their details
        const { data: personas, error: personaError } = await supabase
            .from('personas')
            .select('id, cycle_id, name, occupation, interests, income_level, age, gender, location');

        if (personaError) {
            console.error('[BATCH SEARCH] Personas error:', personaError);
            return NextResponse.json({ success: true, batches: [], total: 0 });
        }

        if (!personas || personas.length === 0) {
            return NextResponse.json({ success: true, batches: [], total: 0 });
        }

        // Score each persona based on keyword matches
        const matchingPersonasByCycle = new Map<string, { count: number; score: number; matchedTerms: Set<string>; sampleOccupations: Set<string>; sampleInterests: Set<string>; ages: number[] }>();

        personas.forEach((persona: any) => {
            // Build searchable text from persona attributes
            const searchText = [
                persona.name || '',
                persona.occupation || '',
                persona.income_level || '',
                persona.location || '',
                persona.gender || '',
                ...(persona.interests || [])
            ].join(' ').toLowerCase();

            // Check if any keyword matches
            let matchScore = 0;
            const matchedTerms: string[] = [];

            searchTerms.forEach((term: string) => {
                if (searchText.includes(term)) {
                    matchScore += 1;
                    matchedTerms.push(term);
                }
            });

            if (matchScore > 0) {
                const cycleId = persona.cycle_id;
                if (!matchingPersonasByCycle.has(cycleId)) {
                    matchingPersonasByCycle.set(cycleId, {
                        count: 0,
                        score: 0,
                        matchedTerms: new Set(),
                        sampleOccupations: new Set(),
                        sampleInterests: new Set(),
                        ages: [],
                    });
                }
                const entry = matchingPersonasByCycle.get(cycleId)!;
                entry.count++;
                entry.score += matchScore;
                matchedTerms.forEach(t => entry.matchedTerms.add(t));
                if (persona.occupation) entry.sampleOccupations.add(persona.occupation);
                (persona.interests || []).slice(0, 2).forEach((i: string) => entry.sampleInterests.add(i));
                if (persona.age) entry.ages.push(persona.age);
            }
        });

        console.log('[BATCH SEARCH] Found matching cycles:', matchingPersonasByCycle.size);

        if (matchingPersonasByCycle.size === 0) {
            return NextResponse.json({ success: true, batches: [], total: 0 });
        }

        // Get cycle and business info
        const cycleIds = [...matchingPersonasByCycle.keys()];
        const { data: cycles } = await supabase
            .from('scoring_cycles')
            .select('id, business_id, created_at')
            .in('id', cycleIds);

        const businessIds = [...new Set((cycles || []).map((c: any) => c.business_id))];
        const { data: businesses } = await supabase
            .from('businesses')
            .select('id, name, description')
            .in('id', businessIds);

        const businessMap = new Map((businesses || []).map((b: any) => [b.id, b]));
        const cycleMap = new Map((cycles || []).map((c: any) => [c.id, c]));

        // Build batch results
        const batches = cycleIds.map((cycleId) => {
            const entry = matchingPersonasByCycle.get(cycleId)!;
            const cycle = cycleMap.get(cycleId);
            const business = cycle ? businessMap.get(cycle.business_id) : null;

            const ages = entry.ages;
            const ageRange = ages.length > 0 ? `${Math.min(...ages)}-${Math.max(...ages)}` : '';

            return {
                id: cycleId,
                business_id: cycle?.business_id || '',
                business_name: business?.name || 'Previous Test',
                business_description: business?.description || '',
                persona_count: entry.count,
                match_score: entry.score,
                matched_terms: [...entry.matchedTerms],
                sample_occupations: [...entry.sampleOccupations].slice(0, 3),
                sample_interests: [...entry.sampleInterests].slice(0, 4),
                age_range: ageRange,
                created_at: cycle?.created_at || new Date().toISOString(),
            };
        }).sort((a, b) => b.match_score - a.match_score);

        console.log('[BATCH SEARCH] Returning batches:', batches.length);

        return NextResponse.json({
            success: true,
            batches,
            total: batches.length,
        });
    } catch (error) {
        console.error('[BATCH SEARCH] Error:', error);
        return NextResponse.json({
            success: true,
            batches: [],
            total: 0,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
}
