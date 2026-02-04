import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ cycleId: string }> }
) {
    try {
        const { cycleId } = await params;
        const supabase = createServerClient();

        // Get cycle info
        const { data: cycle, error: cycleError } = await supabase
            .from('scoring_cycles')
            .select('*, businesses(*)')
            .eq('id', cycleId)
            .single();

        if (cycleError || !cycle) {
            return NextResponse.json(
                { error: 'Cycle not found' },
                { status: 404 }
            );
        }

        // Get hooks with aggregated scores
        const { data: hooks, error: hooksError } = await supabase
            .from('hooks')
            .select('*')
            .eq('business_id', cycle.business_id);

        if (hooksError) {
            return NextResponse.json(
                { error: 'Failed to fetch hooks' },
                { status: 500 }
            );
        }

        // Get all personas
        const { data: personas, error: personasError } = await supabase
            .from('personas')
            .select('*')
            .eq('cycle_id', cycleId);

        if (personasError) {
            return NextResponse.json(
                { error: 'Failed to fetch personas' },
                { status: 500 }
            );
        }

        // Get all votes for this cycle's personas
        const personaIds = personas?.map(p => p.id) || [];

        let votes: { hook_id: string; score: number; persona_id: string; reasoning: string; suggestions: string }[] = [];
        if (personaIds.length > 0) {
            const { data: voteData, error: votesError } = await supabase
                .from('votes')
                .select('*')
                .in('persona_id', personaIds);

            if (!votesError && voteData) {
                votes = voteData;
            }
        }

        // Calculate aggregated scores per hook
        const hooksWithScores = hooks?.map(hook => {
            const hookVotes = votes.filter(v => v.hook_id === hook.id);
            const totalScore = hookVotes.reduce((sum, v) => sum + Number(v.score), 0);
            const averageScore = hookVotes.length > 0 ? totalScore / hookVotes.length : 0;

            return {
                ...hook,
                average_score: Math.round(averageScore * 100) / 100,
                vote_count: hookVotes.length,
                votes: hookVotes.map(v => ({
                    ...v,
                    persona: personas?.find(p => p.id === v.persona_id),
                })),
            };
        });

        return NextResponse.json({
            cycle,
            personas,
            hooks: hooksWithScores,
            total_votes: votes.length,
        });
    } catch (error) {
        console.error('Results API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
