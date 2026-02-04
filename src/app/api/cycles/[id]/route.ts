import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const supabase = createServerClient();

        const { data: cycle, error } = await supabase
            .from('scoring_cycles')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !cycle) {
            return NextResponse.json(
                { error: 'Cycle not found' },
                { status: 404 }
            );
        }

        // Get persona count
        const { count: personaCount } = await supabase
            .from('personas')
            .select('*', { count: 'exact', head: true })
            .eq('cycle_id', id);

        // Get vote count
        const { count: voteCount } = await supabase
            .from('votes')
            .select('*, personas!inner(cycle_id)', { count: 'exact', head: true })
            .eq('personas.cycle_id', id);

        return NextResponse.json({
            ...cycle,
            persona_count: personaCount || 0,
            vote_count: voteCount || 0,
        });
    } catch (error) {
        console.error('Cycle status error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
