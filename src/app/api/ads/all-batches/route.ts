import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET() {
    try {
        const supabase = createServerClient();

        console.log('[ALL BATCHES] Fetching all batches from personas...');

        // Start from personas to find what cycles actually have data
        const { data: personas, error: personaError } = await supabase
            .from('personas')
            .select('cycle_id');

        if (personaError) {
            console.error('[ALL BATCHES] Personas error:', personaError);
            return NextResponse.json({ batches: [], error: personaError.message });
        }

        if (!personas || personas.length === 0) {
            console.log('[ALL BATCHES] No personas found');
            return NextResponse.json({ batches: [], total: 0 });
        }

        // Count personas per cycle
        const personaCountMap = new Map<string, number>();
        personas.forEach((p: any) => {
            personaCountMap.set(p.cycle_id, (personaCountMap.get(p.cycle_id) || 0) + 1);
        });

        const cycleIds = [...personaCountMap.keys()];
        console.log('[ALL BATCHES] Found cycles with personas:', cycleIds.length);

        // Get cycle details
        const { data: cycles } = await supabase
            .from('scoring_cycles')
            .select('id, business_id, created_at')
            .in('id', cycleIds);

        // Get all businesses
        const { data: businesses } = await supabase
            .from('businesses')
            .select('id, name, description');

        const businessMap = new Map((businesses || []).map((b: any) => [b.id, b]));

        // Build batch results
        let batches: any[] = [];

        if (cycles && cycles.length > 0) {
            // Normal case: cycles exist
            batches = cycles.map((cycle: any) => {
                const business = businessMap.get(cycle.business_id);
                return {
                    id: cycle.id,
                    business_id: cycle.business_id,
                    business_name: business?.name || 'Unknown Business',
                    business_description: business?.description || '',
                    persona_count: personaCountMap.get(cycle.id) || 0,
                    created_at: cycle.created_at,
                };
            });
        } else {
            // Fallback: cycles table might not match - create batches from unique cycle_ids
            batches = cycleIds.map((cycleId) => ({
                id: cycleId,
                business_id: '',
                business_name: 'Legacy Batch',
                business_description: 'Personas from previous test',
                persona_count: personaCountMap.get(cycleId) || 0,
                created_at: new Date().toISOString(),
            }));
        }

        console.log('[ALL BATCHES] Returning batches:', batches.length);

        return NextResponse.json({
            success: true,
            batches,
            total: batches.length,
        });
    } catch (error) {
        console.error('[ALL BATCHES] Error:', error);
        return NextResponse.json({
            batches: [],
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
}
