import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { extractPatterns, generatePatternInsights, generatePatternPrompt, HookPattern } from '@/lib/patterns';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

interface ReconstructRequest {
    hook_id: string;
    count: number; // How many reconstructed hooks to generate
}

interface ReconstructedHook {
    hook_text: string;
    improvements: string;
    source_personas: {
        id: string;
        name: string;
        suggestion: string;
        reasoning: string;
    }[];
}

async function callNvidiaAPI(messages: { role: string; content: string }[], temperature: number = 0.5): Promise<string> {
    const apiKey = process.env.NVIDIA_API_KEY;

    if (!apiKey) {
        throw new Error('NVIDIA_API_KEY is not configured');
    }

    const response = await fetch(NVIDIA_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: 'meta/llama-3.1-70b-instruct',
            messages,
            temperature, // Dynamic temperature for creativity control
            max_tokens: 4096, // Increased for more hooks
        }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`NVIDIA API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { hook_id, count = 3, custom_hook, base_score, hook_rules, aggressive_mode = false, hook_history = [] } = body;

        // HOOK MEMORY: Generate "do not repeat" prompt section
        let hookHistoryPrompt = '';
        if (hook_history && hook_history.length > 0) {
            // Sort by score (lowest first) to show worst failures prominently
            const sortedHistory = [...hook_history].sort((a: any, b: any) => a.score - b.score);
            // Take worst 20 hooks to avoid
            const worstHooks = sortedHistory.slice(0, 20);
            // Also get best hooks to learn from
            const bestHooks = sortedHistory.slice(-3);

            hookHistoryPrompt = `
🚫🚫🚫 CRITICAL FAILURE HISTORY - READ CAREFULLY 🚫🚫🚫

These ${worstHooks.length} hooks were ALREADY TRIED and FAILED (scored below target):
${worstHooks.map((h: any, i: number) => `${i + 1}. [SCORE: ${h.score.toFixed(1)}/10] "${h.hook}"`).join('\n')}

BEFORE generating each hook, you MUST:
1. Check if your new hook uses similar words, phrases, or structure as ANY above
2. If similar to ANY failed hook, REJECT IT and try a completely different approach
3. Use DIFFERENT emotional triggers, opening words, and value propositions

${bestHooks.length > 0 && bestHooks[0].score > sortedHistory[0].score ? `
✅ BEST PERFORMING HOOKS (learn from these patterns):
${bestHooks.map((h: any) => `- [SCORE: ${h.score.toFixed(1)}/10] "${h.hook}"`).join('\n')}
` : ''}

MANDATORY DIFFERENTIATION CHECKLIST:
- [ ] Different opening word than all failed hooks
- [ ] Different emotional angle (if fear failed, try curiosity or greed)
- [ ] Different structure (if questions failed, try shocking statements)
- [ ] Different specific numbers/claims than previously used

`;
            console.log(`[RECONSTRUCT] Using hook memory: ${hook_history.length} past attempts, showing ${worstHooks.length} worst, ${bestHooks.length} best`);
        }

        if (!hook_id) {
            return NextResponse.json(
                { error: 'Hook ID is required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Get the original hook
        const { data: hook, error: hookError } = await supabase
            .from('hooks')
            .select('*, businesses(*)')
            .eq('id', hook_id)
            .single();

        if (hookError || !hook) {
            return NextResponse.json(
                { error: 'Hook not found' },
                { status: 404 }
            );
        }

        // Get all votes for this hook with persona info
        const { data: votes, error: votesError } = await supabase
            .from('votes')
            .select('*, personas(*)')
            .eq('hook_id', hook_id)
            .order('score', { ascending: false });

        if (votesError || !votes || votes.length === 0) {
            return NextResponse.json(
                { error: 'No feedback found for this hook' },
                { status: 400 }
            );
        }

        // Use custom hook if provided (for iterative improvement)
        const baseHookText = custom_hook || hook.hook_text;
        const isIteration = !!custom_hook;

        console.log(`[RECONSTRUCT] Generating ${count} reconstructed hooks from ${votes.length} votes`);
        if (isIteration) {
            console.log(`[RECONSTRUCT] Using custom base hook for iteration`);
        }

        // Build the feedback summary for the AI
        const feedbackSummary = votes.map(vote => ({
            persona_name: vote.personas?.name || 'Unknown',
            persona_id: vote.personas?.id || '',
            score: vote.score,
            reasoning: vote.reasoning,
            suggestions: vote.suggestions,
            occupation: vote.personas?.occupation || '',
            age: vote.personas?.age || 0,
        }));

        // Get all votes sorted by score for comprehensive feedback
        const lowScoreVotes = feedbackSummary
            .filter(v => v.score < 6)
            .slice(0, 15); // More low score feedback

        // Get what works (from high-scoring votes)
        const highScoreVotes = feedbackSummary
            .filter(v => v.score >= 6)
            .slice(0, 10); // More high score feedback

        // ============ PATTERN INTELLIGENCE ============
        // Gather historical pattern data for ML-like learning
        let patternPrompt = '';
        try {
            // Get all hooks for this business
            const { data: allHooks } = await supabase
                .from('hooks')
                .select('id, hook_text')
                .eq('business_id', hook.business_id);

            if (allHooks && allHooks.length > 0) {
                const hookIds = allHooks.map(h => h.id);

                // Get votes for pattern analysis
                const { data: allVotes } = await supabase
                    .from('votes')
                    .select('hook_id, score')
                    .in('hook_id', hookIds);

                if (allVotes && allVotes.length > 0) {
                    // Calculate average score per hook
                    const hookScores: { [hookId: string]: number[] } = {};
                    for (const vote of allVotes) {
                        if (!hookScores[vote.hook_id]) hookScores[vote.hook_id] = [];
                        hookScores[vote.hook_id].push(Number(vote.score));
                    }

                    // Extract patterns from each hook with its score
                    const patternsWithScores: Array<{ pattern: HookPattern; score: number }> = [];

                    for (const h of allHooks) {
                        const scores = hookScores[h.id] || [];
                        if (scores.length === 0) continue;

                        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
                        const pattern = extractPatterns(h.hook_text);
                        patternsWithScores.push({ pattern, score: avgScore });
                    }

                    // Generate insights if we have enough data
                    if (patternsWithScores.length >= 3) {
                        const insights = generatePatternInsights(patternsWithScores);
                        patternPrompt = generatePatternPrompt(insights);
                        console.log(`[RECONSTRUCT] Generated pattern insights from ${patternsWithScores.length} hooks`);
                    }

                    // FIND HIGH-SCORING HOOKS (6.5+) AS REAL EXAMPLES
                    const highScoringHooks: { hook_text: string; score: number }[] = [];
                    for (const h of allHooks) {
                        const scores = hookScores[h.id] || [];
                        if (scores.length === 0) continue;
                        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
                        if (avgScore >= 6.5) {
                            highScoringHooks.push({ hook_text: h.hook_text, score: avgScore });
                        }
                    }

                    // Sort by score and add to pattern prompt
                    highScoringHooks.sort((a, b) => b.score - a.score);
                    if (highScoringHooks.length > 0) {
                        patternPrompt += `\n📈 PROVEN HIGH-SCORING HOOKS FROM YOUR BUSINESS (${highScoringHooks.length} examples):\n`;
                        highScoringHooks.slice(0, 5).forEach((h, i) => {
                            patternPrompt += `${i + 1}. [${h.score.toFixed(1)}/10] "${h.hook_text}"\n`;
                        });
                        patternPrompt += `\nAnalyze what makes these hooks score well and apply those patterns!\n`;
                        console.log(`[RECONSTRUCT] Found ${highScoringHooks.length} high-scoring hooks as examples`);
                    }
                }
            }
        } catch (patternError) {
            console.log('[RECONSTRUCT] Pattern analysis failed (non-critical):', patternError);
        }
        // ============ END PATTERN INTELLIGENCE ============

        let systemPrompt: string;
        let userPrompt: string;

        // Build language instruction for system prompt with explicit examples
        let langInstruction = '';
        if (hook_rules?.language && hook_rules.language !== 'english') {
            if (hook_rules.language.toLowerCase() === 'taglish') {
                langInstruction = `

🚨🚨🚨 CRITICAL: WRITE IN TAGLISH (Tagalog-English Mix) 🚨🚨🚨

TAGLISH = Natural mix of Tagalog AND English in ONE sentence!

✅ CORRECT TAGLISH EXAMPLES (Copy this style):
- "Gusto mo bang ma-DOUBLE ang sales mo in just 30 days?"
- "Tigilan mo na ang boring marketing! I-try mo 'to for FREE"
- "Bakit ang mga competitor mo kumikita ng 5x more kaysa sa'yo?"
- "Finally! Ang SECRET formula para ma-SCALE ang business mo"
- "Warning: 97% ng mga business ang FAIL dahil sa mistake na 'to"
- "Alam mo ba kung paano mag-GENERATE ng ₱50k monthly?"
- "Hindi ka pa rin nag-EEARN ng malaki? Here's why..."

❌ WRONG (Pure Tagalog - BAWAL):
- "Maging Isa sa 1% ng mga Matagumpay na Negosyo"
- "Alamin ang Sikreto ng mga Matagumpay"

❌ WRONG (Pure English - BAWAL):
- "Double your sales in 30 days"
- "Learn the secret to success"

RULES:
1. Mix BOTH languages naturally in EVERY sentence
2. Use English for impact words (DOUBLE, FREE, SECRET, SCALE, FAIL)
3. Use Tagalog particles (ang, ng, sa, mo, ka, ba, na, 'to)
4. Keep Filipino grammar structure when appropriate`;
            } else {
                langInstruction = `

🚨🚨🚨 CRITICAL LANGUAGE REQUIREMENT 🚨🚨🚨
You MUST write ALL hooks in ${hook_rules.language.toUpperCase()} ONLY!
NOT English! Every single word must be in ${hook_rules.language}!
If you write in English, you have FAILED the task!`;
            }
        }


        if (isIteration && base_score) {
            // TWO-STAGE GENERATION: Generate many → Self-score → Filter to best
            const generateCount = 20; // Generate 20 candidates
            const returnCount = count; // Return only the best 10

            systemPrompt = `You are a marketing copywriter. Your job is simple: COPY what works.
${langInstruction}

You will be given WINNING hooks that scored well. Your task is to create variations that use the EXACT SAME patterns.

DO NOT be creative. DO NOT try new things. Just copy the winning formula with small changes.`;

            // Build winner analysis from high-scoring hooks in history
            let winnerAnalysis = '';
            const bestHooksFromHistory = hook_history
                ?.filter((h: any) => h.score >= 6.5)
                ?.sort((a: any, b: any) => b.score - a.score)
                ?.slice(0, 3) || [];

            if (bestHooksFromHistory.length > 0) {
                winnerAnalysis = `
🏆 YOUR TOP WINNING HOOKS (COPY THESE PATTERNS):

${bestHooksFromHistory.map((h: any, i: number) => `
WINNER #${i + 1}: "${h.hook}" [Score: ${h.score.toFixed(1)}/10]
`).join('')}

📋 YOUR INSTRUCTIONS:
1. Look at each winner above
2. Identify the PATTERN: structure, emotion, specific numbers, opening word
3. Create ${count} NEW hooks using the SAME patterns
4. Only change the specific claim/number/benefit - keep everything else the same

Example:
- Winner: "Gusto mo bang ma-DOUBLE ang sales mo in just 30 days?"
- Copy #1: "Gusto mo bang ma-TRIPLE ang income mo in just 2 weeks?"
- Copy #2: "Gusto mo bang ma-10X ang customers mo in just 7 days?"
`;
            } else {
                // Fallback if no high-scoring hooks yet
                winnerAnalysis = `
🎯 PROVEN HOOK PATTERNS (use these):

PATTERN 1 - Question + Specific Number:
"Gusto mo bang ma-DOUBLE ang sales mo in just 30 days?"

PATTERN 2 - Warning + Consequence:
"Warning: 97% ng mga business ang FAIL dahil sa mistake na 'to"

PATTERN 3 - Curiosity + Result:
"Ang SECRET formula na ginamit ko para kumita ng ₱100k monthly"

Create ${count} hooks copying ONE of these patterns exactly.
`;
            }

            userPrompt = `Current Hook: "${baseHookText}" [Score: ${base_score.toFixed(1)}/10]

Business: ${hook.businesses?.name || 'Unknown'}
What they sell: ${hook.businesses?.description || ''}
Target customers: ${hook.businesses?.target_audience || ''}
${winnerAnalysis}
${patternPrompt}

❌ WHAT TO FIX (persona complaints):
${lowScoreVotes.slice(0, 5).map(v => `• ${v.persona_name}: "${v.suggestions}"`).join('\n')}

${hook_rules?.language && hook_rules.language !== 'english' ? `🚨 LANGUAGE: ${hook_rules.language.toUpperCase()} ONLY!\n` : ''}${hook_rules?.maxWords && hook_rules.maxWords > 0 ? `🚨 MAX ${hook_rules.maxWords} WORDS!\n` : ''}

Create ${count} hooks. Copy the winning patterns above. Just change the specific numbers/benefits.

JSON ONLY:
[
  {"hook_text": "Your hook copying winner pattern", "improvements": "What pattern you copied", "key_sources": []}
]`;
        } else {
            // FIRST RECONSTRUCTION: Use the original votes
            systemPrompt = `You are an expert marketing copywriter. Create improved versions of this hook based on audience feedback.

HIGH-SCORING HOOKS (7+) USE:
- Specific numbers, timeframes, outcomes
- Emotional triggers (fear, desire, curiosity)
- Clear benefits upfront
- Pattern interrupts`;

            userPrompt = `Original hook: "${baseHookText}"
Current score: ${(feedbackSummary.reduce((sum, v) => sum + v.score, 0) / feedbackSummary.length).toFixed(1)}/10

        Business: ${hook.businesses?.name || 'Unknown'} - ${hook.businesses?.description || ''}
        Target: ${hook.businesses?.target_audience || ''}
${patternPrompt}
${hook_rules?.language && hook_rules.language !== 'english' ? `
🚨 CRITICAL: WRITE ENTIRELY IN ${hook_rules.language.toUpperCase()}! Every word must be in ${hook_rules.language}!
` : ''
                }
${hook_rules?.maxWords && hook_rules.maxWords > 0 ? `🚨 WORD LIMIT: MAXIMUM ${hook_rules.maxWords} WORDS ONLY!
` : ''
                }
        CRITICISM(from personas who scored LOW - address these):
${lowScoreVotes.slice(0, 8).map(v => `- ${v.persona_name}: "${v.suggestions}"`).join('\n')}

        PRAISE(from personas who scored HIGH - keep these):
${highScoreVotes.slice(0, 5).map(v => `- ${v.persona_name}: "${v.reasoning}"`).join('\n')}
${hook_rules ? `
⚠️ ADDITIONAL RULES:
${hook_rules.tone ? `- Use a ${hook_rules.tone} tone` : ''}
${hook_rules.mustInclude ? `- MUST include: ${hook_rules.mustInclude}` : ''}
${hook_rules.mustAvoid ? `- MUST AVOID: ${hook_rules.mustAvoid}` : ''}
${hook_rules.customRules ? `- ${hook_rules.customRules}` : ''}
` : ''
                }

Create ${count} improved versions that address the criticism while keeping what works.
            ${aggressive_mode ? `
🔥 IMPORTANT: Each hook must use a COMPLETELY DIFFERENT angle/approach! Try:
- Different emotional triggers (fear vs desire vs curiosity)
- Different structures (question vs statement vs command)
- Different specifics (numbers, timeframes, outcomes)
- At least 3 should be RADICALLY different from the original!
` : ''
                }

JSON ONLY:
        [{ "hook_text": "...", "improvements": "...", "key_sources": [...] }]`;
        }

        // DYNAMIC TEMPERATURE based on iteration count and history size
        // More iterations = higher creativity to break out of local minima
        let temperature: number;
        const historySize = hook_history?.length || 0;

        if (historySize > 30) {
            // Many attempts, need wild creativity
            temperature = 0.95;
            console.log('[RECONSTRUCT] Using HIGH temperature (0.95) - breaking out of plateau');
        } else if (historySize > 15 || aggressive_mode) {
            // Moderate attempts, increase creativity
            temperature = 0.85;
            console.log('[RECONSTRUCT] Using MEDIUM-HIGH temperature (0.85)');
        } else {
            // Early attempts, balanced exploration
            temperature = 0.75;
            console.log('[RECONSTRUCT] Using BALANCED temperature (0.75)');
        }

        const response = await callNvidiaAPI([
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ], temperature);

        // Parse the response
        let reconstructedHooks: ReconstructedHook[] = [];
        console.log('[RECONSTRUCT] Raw AI response:', response.substring(0, 500));

        try {
            // Try multiple parsing strategies
            let parsed: any[] = [];

            // Strategy 1: Try to find JSON array
            const jsonMatch = response.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
                try {
                    parsed = JSON.parse(jsonMatch[0]);
                } catch (e) {
                    console.log('[RECONSTRUCT] Strategy 1 failed, trying cleanup...');
                }
            }

            // Strategy 2: Clean up common issues and retry
            if (!parsed.length) {
                let cleaned = response
                    .replace(/```json\s */gi, '')
                    .replace(/```\s*/g, '')
                    .replace(/[\u0000-\u001F]+/g, ' ') // Remove control characters
                    .trim();

                const cleanedMatch = cleaned.match(/\[[\s\S]*\]/);
                if (cleanedMatch) {
                    try {
                        parsed = JSON.parse(cleanedMatch[0]);
                    } catch (e) {
                        console.log('[RECONSTRUCT] Strategy 2 failed:', e);
                    }
                }
            }

            // Strategy 3: Extract hooks manually if JSON fails
            if (!parsed.length) {
                console.log('[RECONSTRUCT] JSON parsing failed, extracting hooks manually...');
                // Look for hook_text patterns
                const hookMatches = response.match(/"hook_text"\s*:\s*"([^"]+)"/g);
                if (hookMatches && hookMatches.length > 0) {
                    parsed = hookMatches.map(m => {
                        const text = m.match(/"hook_text"\s*:\s*"([^"]+)"/)?.[1] || '';
                        return { hook_text: text, improvements: 'Auto-extracted', key_sources: [] };
                    });
                    console.log('[RECONSTRUCT] Manually extracted', parsed.length, 'hooks');
                }
            }

            if (!parsed.length) {
                console.error('[RECONSTRUCT] All parsing strategies failed. Response:', response);
                throw new Error('Could not parse any hooks from AI response');
            }

            reconstructedHooks = parsed.map((h: any) => {
                // Show half of all feedback, minimum 25
                const maxSources = Math.max(25, Math.floor(feedbackSummary.length / 2));

                // Find the source personas mentioned
                let sourcePersonas = feedbackSummary
                    .filter(v => h.key_sources?.some((name: string) =>
                        v.persona_name.toLowerCase().includes(name.toLowerCase()) ||
                        name.toLowerCase().includes(v.persona_name.toLowerCase())
                    ))
                    .slice(0, maxSources)
                    .map(v => ({
                        id: v.persona_id,
                        name: v.persona_name,
                        suggestion: v.suggestions,
                        reasoning: v.reasoning,
                        score: v.score,
                        occupation: v.occupation,
                    }));

                // If we need more sources, add from all feedback sorted by score impact
                if (sourcePersonas.length < maxSources) {
                    // Mix of low and high scorers for balanced perspective
                    const allSorted = [...feedbackSummary]
                        .filter(v => !sourcePersonas.find(sp => sp.id === v.persona_id))
                        .sort((a, b) => {
                            // Prioritize extreme scores (very low or very high)
                            const aExtreme = Math.abs(5 - a.score);
                            const bExtreme = Math.abs(5 - b.score);
                            return bExtreme - aExtreme;
                        });

                    const additionalSources = allSorted
                        .slice(0, maxSources - sourcePersonas.length)
                        .map(v => ({
                            id: v.persona_id,
                            name: v.persona_name,
                            suggestion: v.suggestions,
                            reasoning: v.reasoning,
                            score: v.score,
                            occupation: v.occupation,
                        }));
                    sourcePersonas = [...sourcePersonas, ...additionalSources];
                }

                return {
                    hook_text: h.hook_text || 'Error: No hook text',
                    improvements: h.improvements || 'Generated automatically',
                    source_personas: sourcePersonas,
                };
            });
        } catch (parseError) {
            console.error('[RECONSTRUCT] Parse error:', parseError);
            console.error('[RECONSTRUCT] Full response was:', response);
            throw new Error('Failed to parse AI response: ' + (parseError instanceof Error ? parseError.message : 'Unknown'));

        }

        console.log(`[RECONSTRUCT] Generated ${reconstructedHooks.length} hooks`);

        return NextResponse.json({
            original_hook: hook.hook_text,
            reconstructed_hooks: reconstructedHooks,
            total_feedback_used: votes.length,
        });
    } catch (error) {
        console.error('[RECONSTRUCT] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
