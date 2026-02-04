import { NextRequest, NextResponse } from 'next/server';
import { minoResearchHooks, minoCompetitiveAnalysis, minoWebRequest } from '@/lib/mino';
import { createServerClient } from '@/lib/supabase';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

interface HookRules {
    language: string;
    maxWords: number;
    tone: string;
    mustInclude: string;
    mustAvoid: string;
    customRules: string;
}

interface WebEnhancedRequest {
    hook_id: string;
    count?: number;
    custom_hook?: string;
    base_score?: number;
    enable_web_research?: boolean;
    hook_rules?: HookRules;
}

async function callNvidiaAPI(messages: { role: string; content: string }[]): Promise<string> {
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
            temperature: 0.5,
            max_tokens: 2048,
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
        const body: WebEnhancedRequest = await request.json();
        const { hook_id, count = 3, custom_hook, base_score, enable_web_research = true, hook_rules } = body;

        if (!hook_id) {
            return NextResponse.json({ error: 'Hook ID is required' }, { status: 400 });
        }

        const supabase = createServerClient();

        // Get the original hook and business info
        const { data: hook, error: hookError } = await supabase
            .from('hooks')
            .select('*, businesses(*)')
            .eq('id', hook_id)
            .single();

        if (hookError || !hook) {
            return NextResponse.json({ error: 'Hook not found' }, { status: 404 });
        }

        const business = hook.businesses;
        const baseHookText = custom_hook || hook.hook_text;

        console.log(`[WEB-RECONSTRUCT] Starting with web research: ${enable_web_research}`);

        // Perform web research if enabled
        let webResearch = {
            competitorHooks: [] as string[],
            insights: [] as string[],
            topExamples: [] as string[],
            sourcesSearched: 0,
        };

        if (enable_web_research) {
            console.log('[WEB-RECONSTRUCT] Starting MASSIVE web research (200+ sources)...');

            // Research hooks in this industry - now searches 200+ sources
            const hookResearch = await minoResearchHooks(
                business?.industry || business?.name || 'marketing',
                business?.target_audience || 'general audience'
            );

            webResearch.competitorHooks = hookResearch.hooks;
            webResearch.insights = hookResearch.insights;
            webResearch.sourcesSearched = hookResearch.sourcesSearched;

            // Also try to find specific examples
            const exampleSearch = await minoWebRequest(
                `https://www.google.com/search?q=best+${encodeURIComponent(business?.industry || 'marketing')}+ad+headlines+2024`,
                'Extract any ad headlines, hooks, or taglines mentioned. Return as JSON: {"examples": ["..."]}'
            );

            if (exampleSearch.success && exampleSearch.data?.examples) {
                webResearch.topExamples = exampleSearch.data.examples;
            }
            webResearch.sourcesSearched += 1;

            console.log(`[WEB-RECONSTRUCT] MASSIVE RESEARCH COMPLETE:`);
            console.log(`[WEB-RECONSTRUCT]   - Sources searched: ${webResearch.sourcesSearched}`);
            console.log(`[WEB-RECONSTRUCT]   - Competitor hooks found: ${webResearch.competitorHooks.length}`);
            console.log(`[WEB-RECONSTRUCT]   - Insights gathered: ${webResearch.insights.length}`);
        }

        // Build the enhanced prompt with web research
        const systemPrompt = `You are a world-class direct response copywriter with access to MASSIVE market research from ${webResearch.sourcesSearched}+ sources.

YOUR JOB: Create hooks that OUTPERFORM the competition based on real competitor data.

HIGH-CONVERTING HOOKS ALWAYS:
1. Lead with a SPECIFIC benefit or outcome (numbers, timeframes)
2. Create CURIOSITY or URGENCY
3. Speak directly to the target audience's PAIN POINTS
4. Stand out from generic competitor messaging
5. Use PATTERN INTERRUPTS to stop the scroll
6. COMBINE the best elements from multiple competitor hooks

${base_score ? `CURRENT SCORE: ${base_score}/10 - Beat this score.` : ''}`;

        let userPrompt = `CURRENT HOOK: "${baseHookText}"
${base_score ? `This scored ${base_score}/10 - you need to beat it.` : ''}

BUSINESS INFO:
- Name: ${business?.name || 'Unknown'}
- Industry: ${business?.industry || 'General'}
- Description: ${business?.description || ''}
- Target Audience: ${business?.target_audience || ''}

`;

        // Add web research context if available - now includes MANY more examples
        if (webResearch.competitorHooks.length > 0) {
            userPrompt += `
================================================================
TOP ${Math.min(50, webResearch.competitorHooks.length)} COMPETITOR HOOKS FROM ${webResearch.sourcesSearched}+ SOURCES:
================================================================
${webResearch.competitorHooks.slice(0, 50).map((h, i) => `${i + 1}. "${h}"`).join('\n')}

`;
        }

        if (webResearch.insights.length > 0) {
            userPrompt += `
MARKET INSIGHTS:
${webResearch.insights.slice(0, 5).map(i => `- ${i}`).join('\n')}

`;
        }

        if (webResearch.topExamples.length > 0) {
            userPrompt += `
TRENDING AD EXAMPLES:
${webResearch.topExamples.slice(0, 5).map(e => `- "${e}"`).join('\n')}

`;
        }

        // Add hook generation rules if specified
        if (hook_rules) {
            let rulesSection = `
================================================================
⚠️ STRICT HOOK GENERATION RULES - MUST FOLLOW:
================================================================
`;
            if (hook_rules.language && hook_rules.language !== 'english') {
                const languageNames: { [key: string]: string } = {
                    taglish: 'Taglish (mix of Tagalog and English)',
                    tagalog: 'pure Tagalog',
                    spanish: 'Spanish',
                    french: 'French',
                    german: 'German'
                };
                rulesSection += `- LANGUAGE: Write hooks in ${languageNames[hook_rules.language] || hook_rules.language}\n`;
            }
            if (hook_rules.maxWords > 0) {
                rulesSection += `- WORD LIMIT: Maximum ${hook_rules.maxWords} words per hook. DO NOT EXCEED THIS.\n`;
            }
            if (hook_rules.tone) {
                rulesSection += `- TONE: The hook must have a ${hook_rules.tone} tone\n`;
            }
            if (hook_rules.mustInclude) {
                rulesSection += `- MUST INCLUDE these words/phrases: ${hook_rules.mustInclude}\n`;
            }
            if (hook_rules.mustAvoid) {
                rulesSection += `- MUST AVOID these words/phrases: ${hook_rules.mustAvoid}\n`;
            }
            if (hook_rules.customRules) {
                rulesSection += `- CUSTOM RULES: ${hook_rules.customRules}\n`;
            }
            userPrompt += rulesSection + '\n';
        }

        userPrompt += `
CREATE ${count} NEW HOOKS that:
1. Are SIGNIFICANTLY better than the current hook
2. LEARN from the competitor examples above
3. Use proven patterns but are UNIQUE to this business
4. Will score HIGHER than the current version
${hook_rules?.maxWords ? `5. Are EXACTLY ${hook_rules.maxWords} words or less (COUNT THE WORDS!)` : ''}
${hook_rules?.language && hook_rules.language !== 'english' ? `6. Are written in ${hook_rules.language.toUpperCase()}` : ''}

RESPOND ONLY WITH JSON:
[
  {
    "hook_text": "Your improved hook",
    "improvements": "What makes this better",
    "inspired_by": "Which competitor pattern/technique inspired this"
  }
]`;

        console.log('[WEB-RECONSTRUCT] Generating hooks with web context...');

        const response = await callNvidiaAPI([
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ]);

        // Parse the response
        let reconstructedHooks = [];
        try {
            const jsonMatch = response.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
                reconstructedHooks = JSON.parse(jsonMatch[0]).map((h: any) => ({
                    hook_text: h.hook_text,
                    improvements: h.improvements,
                    inspired_by: h.inspired_by || '',
                    source_personas: [], // No personas in web-enhanced mode
                }));
            }
        } catch (parseError) {
            console.error('[WEB-RECONSTRUCT] Parse error:', parseError);
            throw new Error('Failed to parse AI response');
        }

        console.log(`[WEB-RECONSTRUCT] Generated ${reconstructedHooks.length} hooks`);

        return NextResponse.json({
            original_hook: hook.hook_text,
            reconstructed_hooks: reconstructedHooks,
            web_research: {
                sources_searched: webResearch.sourcesSearched,
                competitor_hooks_found: webResearch.competitorHooks.length,
                insights_found: webResearch.insights.length,
                examples_found: webResearch.topExamples.length,
            },
        });
    } catch (error) {
        console.error('[WEB-RECONSTRUCT] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
