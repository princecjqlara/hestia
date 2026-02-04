import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { scoreAdParallel } from '@/lib/kimi-vision';
import { GeneratedPersona, StaticAd } from '@/types';

export const maxDuration = 300; // 5 minutes max

interface ProcessAdsRequest {
    cycle_id: string;
    business_id: string;
    ad_ideas?: string[]; // User-provided ad ideas/concepts
}

export async function POST(request: NextRequest) {
    try {
        const body: ProcessAdsRequest = await request.json();
        const { cycle_id, business_id, ad_ideas = [] } = body;

        console.log(`[AD PROCESS] Received ${ad_ideas.length} ad ideas for context`);

        if (!cycle_id || !business_id) {
            return NextResponse.json(
                { error: 'cycle_id and business_id are required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Get business info
        const { data: business, error: businessError } = await supabase
            .from('businesses')
            .select('*')
            .eq('id', business_id)
            .single();

        if (businessError || !business) {
            return NextResponse.json(
                { error: 'Business not found' },
                { status: 404 }
            );
        }

        // Get all static ads for this business
        const { data: ads, error: adsError } = await supabase
            .from('static_ads')
            .select('*')
            .eq('business_id', business_id);

        if (adsError || !ads || ads.length === 0) {
            return NextResponse.json(
                { error: 'No ads found for this business' },
                { status: 400 }
            );
        }

        // Get all personas from this cycle
        const { data: personas, error: personasError } = await supabase
            .from('personas')
            .select('*')
            .eq('cycle_id', cycle_id);

        if (personasError || !personas || personas.length === 0) {
            return NextResponse.json(
                { error: 'No personas found for this cycle. Generate personas first.' },
                { status: 400 }
            );
        }

        console.log(`[AD PROCESS] Scoring ${ads.length} ads with ${personas.length} personas in PARALLEL`);

        // Convert database personas to GeneratedPersona format
        const generatedPersonas: GeneratedPersona[] = personas.map(p => ({
            name: p.name,
            age: p.age,
            gender: p.gender,
            occupation: p.occupation,
            income_level: p.income_level,
            education: p.education,
            location: p.location,
            interests: p.interests || [],
            pain_points: p.pain_points || [],
            buying_behaviors: p.buying_behaviors || [],
            personality_summary: p.personality_summary,
        }));

        let totalVotes = 0;

        // Score each ad with ALL personas in PARALLEL
        for (const ad of ads as StaticAd[]) {
            console.log(`[AD PROCESS] Scoring ad: "${ad.image_name}" with ${personas.length} personas`);

            // Combine ad description with user's ad ideas for context
            const contextDescription = ad_ideas.length > 0
                ? `${ad.description || ''}\n\nAd Concepts/Ideas:\n${ad_ideas.map((idea, i) => `${i + 1}. ${idea}`).join('\n')}`
                : ad.description || '';

            const scoreResults = await scoreAdParallel(
                generatedPersonas,
                ad.image_url,
                contextDescription,
                business.name,
                business.description || ''
            );

            // Save all votes for this ad
            const voteRecords = scoreResults.map((result, i) => ({
                persona_id: personas[i].id,
                ad_id: ad.id,
                score: result.score,
                reasoning: result.reasoning,
                suggestions: result.suggestions,
                visual_analysis: result.visual_analysis,
                dimensions: result.dimensions,
                critiques: result.critiques,
            }));

            const { error: voteError } = await supabase
                .from('ad_votes')
                .insert(voteRecords);

            if (!voteError) {
                totalVotes += scoreResults.length;
                console.log(`[AD PROCESS] Saved ${scoreResults.length} votes for ad "${ad.image_name}"`);
            } else {
                console.error('[AD PROCESS] Vote save error:', voteError);
            }
        }

        console.log(`[AD PROCESS] Complete! ${totalVotes} ad votes recorded`);

        return NextResponse.json({
            success: true,
            ads_scored: ads.length,
            personas_used: personas.length,
            total_votes: totalVotes,
        });
    } catch (error) {
        console.error('[AD PROCESS] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
