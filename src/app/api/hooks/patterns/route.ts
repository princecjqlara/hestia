import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { extractPatterns, generatePatternInsights, generatePatternPrompt, HookPattern, PatternInsight } from '@/lib/patterns';

// GET: Analyze patterns for a business and return insights
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const businessId = searchParams.get('business_id');

        if (!businessId) {
            return NextResponse.json(
                { error: 'business_id is required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Get all hooks with their scores for this business
        const { data: hooks, error: hooksError } = await supabase
            .from('hooks')
            .select('id, hook_text, business_id')
            .eq('business_id', businessId);

        if (hooksError) {
            console.error('[PATTERNS] Error fetching hooks:', hooksError);
            return NextResponse.json({ error: 'Failed to fetch hooks' }, { status: 500 });
        }

        if (!hooks || hooks.length === 0) {
            return NextResponse.json({
                insights: [],
                prompt_addition: '',
                message: 'No hooks found for pattern analysis'
            });
        }

        // Get votes for these hooks to calculate average scores
        const hookIds = hooks.map(h => h.id);
        const { data: votes, error: votesError } = await supabase
            .from('votes')
            .select('hook_id, score')
            .in('hook_id', hookIds);

        if (votesError) {
            console.error('[PATTERNS] Error fetching votes:', votesError);
        }

        // Calculate average score per hook
        const hookScores: { [hookId: string]: number[] } = {};
        for (const vote of (votes || [])) {
            if (!hookScores[vote.hook_id]) hookScores[vote.hook_id] = [];
            hookScores[vote.hook_id].push(Number(vote.score));
        }

        // Extract patterns from each hook with its score
        const patternsWithScores: Array<{ pattern: HookPattern; score: number }> = [];

        for (const hook of hooks) {
            const scores = hookScores[hook.id] || [];
            if (scores.length === 0) continue;

            const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
            const pattern = extractPatterns(hook.hook_text);

            patternsWithScores.push({ pattern, score: avgScore });
        }

        // Generate insights
        const insights = generatePatternInsights(patternsWithScores);
        const promptAddition = generatePatternPrompt(insights);

        // Calculate overall statistics
        const allScores = patternsWithScores.map(p => p.score);
        const avgScore = allScores.length > 0
            ? allScores.reduce((a, b) => a + b, 0) / allScores.length
            : 0;

        console.log(`[PATTERNS] Analyzed ${patternsWithScores.length} hooks for business ${businessId}`);
        console.log(`[PATTERNS] Found ${insights.filter(i => i.recommendation === 'use').length} positive patterns`);

        return NextResponse.json({
            total_hooks_analyzed: patternsWithScores.length,
            average_score: Math.round(avgScore * 100) / 100,
            insights,
            prompt_addition: promptAddition,
            top_patterns: {
                best_structure: insights.find(i => i.pattern_type === 'structure' && i.recommendation === 'use')?.pattern_value,
                best_emotion: insights.find(i => i.pattern_type === 'emotion' && i.recommendation === 'use')?.pattern_value,
                best_opening: insights.find(i => i.pattern_type === 'opening' && i.recommendation === 'use')?.pattern_value,
            }
        });

    } catch (error) {
        console.error('[PATTERNS] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// POST: Store pattern data for a hook (called after scoring)
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { hook_id, business_id, hook_text, score, iteration_number, is_best } = body;

        if (!hook_text || score === undefined) {
            return NextResponse.json(
                { error: 'hook_text and score are required' },
                { status: 400 }
            );
        }

        // Extract patterns
        const pattern = extractPatterns(hook_text);

        const supabase = createServerClient();

        // Store pattern data
        const { error: insertError } = await supabase
            .from('hook_patterns')
            .insert({
                hook_id,
                business_id,
                hook_text,
                score,
                structure: pattern.structure,
                primary_emotion: pattern.primary_emotion,
                secondary_emotion: pattern.secondary_emotion,
                word_count: pattern.word_count,
                has_number: pattern.has_number,
                has_timeframe: pattern.has_timeframe,
                has_money_reference: pattern.has_money_reference,
                has_question_mark: pattern.has_question_mark,
                has_call_to_action: pattern.has_call_to_action,
                opening_type: pattern.opening_type,
                power_words: pattern.power_words,
                iteration_number: iteration_number || 1,
                is_best_in_iteration: is_best || false,
            });

        if (insertError) {
            // Table might not exist yet - log but don't fail
            console.log('[PATTERNS] Could not store pattern (table may not exist):', insertError.message);
        }

        // Update effectiveness scores
        await updatePatternEffectiveness(supabase, business_id, pattern, score);

        return NextResponse.json({
            success: true,
            pattern,
            message: 'Pattern stored successfully'
        });

    } catch (error) {
        console.error('[PATTERNS] Error storing pattern:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// Helper function to update pattern effectiveness aggregates
async function updatePatternEffectiveness(
    supabase: ReturnType<typeof createServerClient>,
    businessId: string,
    pattern: HookPattern,
    score: number
) {
    const updates = [
        { type: 'structure', value: pattern.structure },
        { type: 'emotion', value: pattern.primary_emotion },
        { type: 'opening', value: pattern.opening_type },
        { type: 'feature', value: pattern.has_number ? 'has_number' : 'no_number' },
        { type: 'feature', value: pattern.has_timeframe ? 'has_timeframe' : 'no_timeframe' },
    ];

    for (const { type, value } of updates) {
        try {
            // Try to get existing record
            const { data: existing } = await supabase
                .from('pattern_effectiveness')
                .select('*')
                .eq('business_id', businessId)
                .eq('pattern_type', type)
                .eq('pattern_value', value)
                .single();

            if (existing) {
                // Update existing
                const newTotal = existing.total_uses + 1;
                const newAvg = ((existing.average_score * existing.total_uses) + score) / newTotal;

                await supabase
                    .from('pattern_effectiveness')
                    .update({
                        total_uses: newTotal,
                        average_score: Math.round(newAvg * 100) / 100,
                        best_score: Math.max(existing.best_score, score),
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', existing.id);
            } else {
                // Insert new
                await supabase
                    .from('pattern_effectiveness')
                    .insert({
                        business_id: businessId,
                        pattern_type: type,
                        pattern_value: value,
                        total_uses: 1,
                        average_score: score,
                        best_score: score,
                    });
            }
        } catch (err) {
            // Table might not exist - silently continue
            console.log('[PATTERNS] Could not update effectiveness:', err);
        }
    }
}
