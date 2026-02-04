import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET() {
    try {
        const supabase = createServerClient();

        // Check what's in the database (without persona_count column)
        const { data: businesses, error: bizErr } = await supabase
            .from('businesses')
            .select('id, name')
            .limit(10);

        const { data: cycles, error: cycleErr } = await supabase
            .from('scoring_cycles')
            .select('id, business_id, created_at')
            .limit(10);

        const { data: personas, error: personaErr } = await supabase
            .from('personas')
            .select('id, cycle_id, name');

        // Count personas per cycle
        const personaCounts: Record<string, number> = {};
        (personas || []).forEach((p: any) => {
            personaCounts[p.cycle_id] = (personaCounts[p.cycle_id] || 0) + 1;
        });

        return NextResponse.json({
            businesses: {
                count: businesses?.length || 0,
                data: businesses,
                error: bizErr?.message,
            },
            scoring_cycles: {
                count: cycles?.length || 0,
                data: cycles,
                error: cycleErr?.message,
            },
            personas: {
                total_count: personas?.length || 0,
                by_cycle: personaCounts,
                sample: (personas || []).slice(0, 5),
                error: personaErr?.message,
            },
        });
    } catch (error) {
        return NextResponse.json({
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
}
