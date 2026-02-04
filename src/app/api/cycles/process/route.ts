import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { generatePersonasParallel, scoreHookParallel } from '@/lib/nvidia';
import { Business, Hook, GeneratedPersona } from '@/types';

export const maxDuration = 300; // 5 minutes max

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { cycle_id, business, hooks, target_personas, selected_batch_ids = [] } = body;

        console.log('[PROCESS] Starting PARALLEL processing for cycle:', cycle_id);
        console.log('[PROCESS] Target new personas:', target_personas, 'Hooks:', hooks.length);
        console.log('[PROCESS] Selected batches for reuse:', selected_batch_ids.length);

        const supabase = createServerClient();

        let allPersonas: any[] = [];
        let reusedCount = 0;

        // Step 1: Copy personas from selected batches
        if (selected_batch_ids.length > 0) {
            console.log(`[PROCESS] Fetching personas from ${selected_batch_ids.length} batches...`);

            const { data: existingPersonas, error: fetchError } = await supabase
                .from('personas')
                .select('*')
                .in('cycle_id', selected_batch_ids);

            if (!fetchError && existingPersonas && existingPersonas.length > 0) {
                reusedCount = existingPersonas.length;
                console.log(`[PROCESS] Found ${reusedCount} personas to reuse`);

                // Copy personas to new cycle
                const reusedRecords = existingPersonas.map(persona => ({
                    cycle_id,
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

                const { data: savedReused, error: saveReusedError } = await supabase
                    .from('personas')
                    .insert(reusedRecords)
                    .select();

                if (!saveReusedError && savedReused) {
                    allPersonas = savedReused.map(p => ({
                        id: p.id,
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
                    console.log(`[PROCESS] Copied ${savedReused.length} personas to new cycle`);
                }
            }
        }

        // Step 2: Generate NEW personas (if target_personas > 0)
        if (target_personas > 0) {
            console.log(`[PROCESS] Generating ${target_personas} NEW personas in PARALLEL...`);

            const generatedPersonas = await generatePersonasParallel(
                business.name,
                business.description,
                business.target_audience,
                business.location,
                target_personas,
                async (completed, total) => {
                    await supabase
                        .from('scoring_cycles')
                        .update({ completed_personas: reusedCount + completed })
                        .eq('id', cycle_id);
                }
            );

            console.log(`[PROCESS] Generated ${generatedPersonas.length} personas. Saving to database...`);

            // Save new personas to database
            const personaRecords = generatedPersonas.map(persona => ({
                cycle_id,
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

            const { data: savedPersonas, error: saveError } = await supabase
                .from('personas')
                .insert(personaRecords)
                .select();

            if (saveError) {
                console.error('[PROCESS] Error saving new personas:', saveError);
                throw new Error('Failed to save personas');
            }

            // Add new personas to allPersonas
            savedPersonas!.forEach((p, i) => {
                allPersonas.push({
                    id: p.id,
                    ...generatedPersonas[i],
                });
            });

            console.log(`[PROCESS] Total personas: ${allPersonas.length} (${reusedCount} reused + ${generatedPersonas.length} new)`);
        }

        console.log(`[PROCESS] Starting PARALLEL scoring with ${allPersonas.length} personas...`);

        // Update status to scoring
        await supabase
            .from('scoring_cycles')
            .update({ status: 'scoring' })
            .eq('id', cycle_id);

        // Score ALL hooks with ALL personas in PARALLEL
        let totalVotes = 0;

        for (const hook of hooks as Hook[]) {
            console.log(`[PROCESS] Scoring hook: "${hook.hook_text.substring(0, 40)}..." against ${allPersonas.length} personas`);

            const scoreResults = await scoreHookParallel(
                allPersonas,
                hook.hook_text,
                business.name,
                business.description
            );

            // Save all votes for this hook
            const voteRecords = scoreResults.map((result, i) => ({
                persona_id: allPersonas[i].id,
                hook_id: hook.id,
                score: result.score,
                reasoning: result.reasoning,
                suggestions: result.suggestions,
                dimensions: result.dimensions,
                critiques: result.critiques,
            }));

            const { error: voteError } = await supabase
                .from('votes')
                .insert(voteRecords);

            if (voteError) {
                console.error('[PROCESS] Error saving votes:', voteError);
            } else {
                totalVotes += scoreResults.length;
            }

            // Update progress
            await supabase
                .from('scoring_cycles')
                .update({ completed_scores: totalVotes })
                .eq('id', cycle_id);
        }

        // Mark cycle as completed
        await supabase
            .from('scoring_cycles')
            .update({
                status: 'completed',
                completed_at: new Date().toISOString(),
            })
            .eq('id', cycle_id);

        console.log(`[PROCESS] Completed! ${allPersonas.length} personas (${reusedCount} reused), ${totalVotes} votes`);

        return NextResponse.json({
            success: true,
            message: 'Processing completed',
            personas: allPersonas.length,
            reused: reusedCount,
            votes: totalVotes,
        });
    } catch (error) {
        console.error('[PROCESS] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
