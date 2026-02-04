import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { generatePersona, scoreHook } from '@/lib/nvidia';
import { StartCycleRequest, Business, Hook, GeneratedPersona } from '@/types';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { business_id, target_personas = 100, selected_batch_ids = [] } = body;

        if (!business_id) {
            return NextResponse.json(
                { error: 'Business ID is required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Get business details
        const { data: business, error: businessError } = await supabase
            .from('businesses')
            .select('*')
            .eq('id', business_id)
            .single();

        if (businessError || !business) {
            console.error('[CYCLE] Business not found:', businessError);
            return NextResponse.json(
                { error: 'Business not found' },
                { status: 404 }
            );
        }

        // Get hooks for this business
        const { data: hooks, error: hooksError } = await supabase
            .from('hooks')
            .select('*')
            .eq('business_id', business_id);

        if (hooksError || !hooks || hooks.length === 0) {
            console.error('[CYCLE] No hooks found:', hooksError);
            return NextResponse.json(
                { error: 'No hooks found for this business. Add hooks first.' },
                { status: 400 }
            );
        }

        console.log('[CYCLE] Starting cycle for business:', business.name);
        console.log('[CYCLE] Hooks to score:', hooks.length);
        console.log('[CYCLE] Target new personas:', target_personas);
        console.log('[CYCLE] Selected batch IDs:', selected_batch_ids);

        // Create scoring cycle
        const { data: cycle, error: cycleError } = await supabase
            .from('scoring_cycles')
            .insert({
                business_id,
                target_personas,
                status: 'generating',
            })
            .select()
            .single();

        if (cycleError || !cycle) {
            console.error('[CYCLE] Failed to create cycle:', cycleError);
            return NextResponse.json(
                { error: 'Failed to create scoring cycle' },
                { status: 500 }
            );
        }

        console.log('[CYCLE] Created cycle:', cycle.id);

        // Start async processing - use a separate fetch to keep it running
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        fetch(`${appUrl}/api/cycles/process`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                cycle_id: cycle.id,
                business,
                hooks,
                target_personas,
                selected_batch_ids, // Pass selected batches for persona reuse
            }),
        }).catch(err => console.error('[CYCLE] Process fetch error:', err));

        return NextResponse.json({
            cycle_id: cycle.id,
            status: 'generating',
            message: `Started generating ${target_personas} personas${selected_batch_ids.length > 0 ? ` + reusing personas from ${selected_batch_ids.length} batches` : ''}`,
        });
    } catch (error) {
        console.error('[CYCLE] Start error:', error);
        return NextResponse.json(
            { error: 'Internal server error: ' + (error instanceof Error ? error.message : 'Unknown') },
            { status: 500 }
        );
    }
}
