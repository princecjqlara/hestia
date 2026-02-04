import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { generatePersonasParallel } from '@/lib/nvidia';

export const maxDuration = 300;

interface GeneratePersonasRequest {
    business_id: string;
    count?: number;
    selected_batch_ids?: string[];
}

export async function POST(request: NextRequest) {
    try {
        const body: GeneratePersonasRequest = await request.json();
        const { business_id, count = 50, selected_batch_ids = [] } = body;

        if (!business_id) {
            return NextResponse.json({ error: 'business_id is required' }, { status: 400 });
        }

        const supabase = createServerClient();

        // Get business info
        const { data: business, error: businessError } = await supabase
            .from('businesses')
            .select('*')
            .eq('id', business_id)
            .single();

        if (businessError || !business) {
            return NextResponse.json({ error: 'Business not found' }, { status: 404 });
        }

        console.log(`[AD PERSONAS] Building pool for: ${business.name}`);

        // Get personas from selected batches
        let existingPersonas: any[] = [];
        let reusedCount = 0;

        if (selected_batch_ids.length > 0) {
            console.log(`[AD PERSONAS] Fetching personas from ${selected_batch_ids.length} selected batches`);

            const { data: batchPersonas, error: batchError } = await supabase
                .from('personas')
                .select('*')
                .in('cycle_id', selected_batch_ids);

            if (!batchError && batchPersonas) {
                existingPersonas = batchPersonas;
                reusedCount = existingPersonas.length;
                console.log(`[AD PERSONAS] Found ${reusedCount} personas from selected batches`);
            }
        }

        // Create a new cycle
        const { data: cycle, error: cycleError } = await supabase
            .from('scoring_cycles')
            .insert({
                business_id: business_id,
                status: 'completed',
            })
            .select()
            .single();

        if (cycleError || !cycle) {
            console.error('[AD PERSONAS] Cycle creation error:', cycleError);
            return NextResponse.json({ error: 'Failed to create scoring cycle' }, { status: 500 });
        }

        let savedPersonas: any[] = [];

        // Copy personas from selected batches
        if (existingPersonas.length > 0) {
            const reusedRecords = existingPersonas.map(persona => ({
                cycle_id: cycle.id,
                name: persona.name,
                age: persona.age,
                gender: persona.gender,
                occupation: persona.occupation,
                income_level: persona.income_level,
                education: persona.education,
                location: persona.location,
                interests: persona.interests,
                pain_points: persona.pain_points,
                buying_behaviors: persona.buying_behaviors,
                personality_summary: persona.personality_summary,
            }));

            const { data: reusedSaved, error: reusedError } = await supabase
                .from('personas')
                .insert(reusedRecords)
                .select();

            if (!reusedError && reusedSaved) {
                savedPersonas = [...savedPersonas, ...reusedSaved];
                console.log(`[AD PERSONAS] Copied ${reusedSaved.length} personas from batches`);
            }
        }

        // Generate new personas IN PARALLEL using all 5 API keys
        if (count > 0) {
            console.log(`[AD PERSONAS] Generating ${count} new personas in PARALLEL`);

            const newPersonas = await generatePersonasParallel(
                business.name,
                business.description || '',
                business.target_audience || '',
                business.location || '',
                count
            );

            // Save all new personas
            const newRecords = newPersonas.map(persona => ({
                cycle_id: cycle.id,
                name: persona.name,
                age: persona.age,
                gender: persona.gender,
                occupation: persona.occupation,
                income_level: persona.income_level,
                education: persona.education,
                location: persona.location,
                interests: persona.interests,
                pain_points: persona.pain_points,
                buying_behaviors: persona.buying_behaviors,
                personality_summary: persona.personality_summary,
            }));

            const { data: newSaved, error: newError } = await supabase
                .from('personas')
                .insert(newRecords)
                .select();

            if (!newError && newSaved) {
                savedPersonas = [...savedPersonas, ...newSaved];
                console.log(`[AD PERSONAS] Saved ${newSaved.length} new personas`);
            }
        }

        console.log(`[AD PERSONAS] Total: ${savedPersonas.length} personas (${reusedCount} reused, ${savedPersonas.length - reusedCount} new)`);

        return NextResponse.json({
            success: true,
            cycle_id: cycle.id,
            persona_count: savedPersonas.length,
            reused_count: reusedCount,
            new_count: savedPersonas.length - reusedCount,
            personas: savedPersonas,
        });
    } catch (error) {
        console.error('[AD PERSONAS] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
