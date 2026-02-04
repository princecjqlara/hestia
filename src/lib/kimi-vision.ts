import { GeneratedPersona } from '@/types';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

// All available API keys for parallel processing
const API_KEYS = [
    process.env.NVIDIA_API_KEY,
    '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',
    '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',
    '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',
    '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',
].filter(Boolean) as string[];

console.log(`[KIMI PARALLEL] Initialized with ${API_KEYS.length} API keys`);

interface KimiMessage {
    role: 'system' | 'user' | 'assistant';
    content: string | { type: string; text?: string; image_url?: { url: string } }[];
}

interface KimiResponse {
    choices: {
        message: {
            content: string;
        };
    }[];
}

export interface AdScoreResult {
    score: number;
    reasoning: string;
    suggestions: string;
    visual_analysis: string;
    dimensions: {
        uniqueness: number;
        clarity: number;
        emotional_impact: number;
        relevance: number;
        memorability: number;
        action_motivation: number;
        visual_appeal: number;
        brand_alignment: number;
    };
    critiques: string[];
}

async function callKimiAPIWithKey(messages: KimiMessage[], apiKey: string): Promise<string> {
    const response = await fetch(NVIDIA_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            // Using Nemotron Nano VL - much faster than Kimi K2.5!
            model: 'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
            messages,
            max_tokens: 4096,
            temperature: 0.8,
            top_p: 1.0,
            stream: false,
        }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Vision API error: ${response.status} - ${error.slice(0, 100)}`);
    }

    const data: KimiResponse = await response.json();
    return data.choices[0].message.content;
}

function extractJSON(text: string): string {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        return jsonMatch[0];
    }
    throw new Error('No JSON found in response');
}

// Score a single ad with a specific key
async function scoreAdWithVisionWithKey(
    persona: GeneratedPersona,
    imageUrl: string,
    adDescription: string,
    businessName: string,
    businessDescription: string,
    apiKey: string
): Promise<AdScoreResult> {
    const systemPrompt = `You are ${persona.name}, a ${persona.age}-year-old ${persona.occupation} living in ${persona.location}.

Your profile:
- Gender: ${persona.gender}
- Income: ${persona.income_level}
- Education: ${persona.education}
- Interests: ${persona.interests.join(', ')}
- Pain Points: ${persona.pain_points.join(', ')}
- Buying Behaviors: ${persona.buying_behaviors.join(', ')}
- Personality: ${persona.personality_summary}

You are a critical evaluator of advertisements. Be brutally honest.
Always respond with valid JSON only, no additional text.`;

    const userPrompt = `You are looking at a static advertisement for "${businessName}" (${businessDescription}).

${adDescription ? `Ad description: ${adDescription}` : ''}

Evaluate this ad CRITICALLY on these dimensions (0-10 each):
1. UNIQUENESS, 2. CLARITY, 3. EMOTIONAL IMPACT, 4. RELEVANCE, 5. MEMORABILITY, 6. ACTION MOTIVATION, 7. VISUAL APPEAL, 8. BRAND ALIGNMENT

Respond ONLY with this JSON:
{
  "score": 6.5,
  "visual_analysis": "What you see in the ad...",
  "dimensions": {
    "uniqueness": 4, "clarity": 7, "emotional_impact": 3,
    "relevance": 5, "memorability": 2, "action_motivation": 4,
    "visual_appeal": 6, "brand_alignment": 5
  },
  "critiques": ["critique1", "critique2"],
  "reasoning": "Overall explanation",
  "suggestions": "What would make this ad work for you"
}`;

    const messages: KimiMessage[] = [
        { role: 'system', content: systemPrompt },
        {
            role: 'user',
            content: [
                { type: 'image_url', image_url: { url: imageUrl } },
                { type: 'text', text: userPrompt }
            ]
        }
    ];

    const response = await callKimiAPIWithKey(messages, apiKey);
    const jsonStr = extractJSON(response);
    const result = JSON.parse(jsonStr);

    return {
        score: parseFloat(result.score) || 0,
        reasoning: result.reasoning || '',
        suggestions: result.suggestions || '',
        visual_analysis: result.visual_analysis || '',
        dimensions: {
            uniqueness: result.dimensions?.uniqueness || 5,
            clarity: result.dimensions?.clarity || 5,
            emotional_impact: result.dimensions?.emotional_impact || 5,
            relevance: result.dimensions?.relevance || 5,
            memorability: result.dimensions?.memorability || 5,
            action_motivation: result.dimensions?.action_motivation || 5,
            visual_appeal: result.dimensions?.visual_appeal || 5,
            brand_alignment: result.dimensions?.brand_alignment || 5,
        },
        critiques: result.critiques || [],
    };
}

// PARALLEL AD SCORING - Score an ad against N personas simultaneously
export async function scoreAdParallel(
    personas: GeneratedPersona[],
    imageUrl: string,
    adDescription: string,
    businessName: string,
    businessDescription: string,
    onProgress?: (completed: number, total: number) => void
): Promise<AdScoreResult[]> {
    console.log(`[KIMI PARALLEL] Scoring ad against ${personas.length} personas with ${API_KEYS.length} keys`);

    const results: AdScoreResult[] = [];
    const batchSize = API_KEYS.length; // Process 5 at once

    for (let i = 0; i < personas.length; i += batchSize) {
        const batchPersonas = personas.slice(i, i + batchSize);
        const batchPromises: Promise<AdScoreResult>[] = [];

        batchPersonas.forEach((persona, j) => {
            const keyIndex = j % API_KEYS.length;
            batchPromises.push(
                scoreAdWithVisionWithKey(persona, imageUrl, adDescription, businessName, businessDescription, API_KEYS[keyIndex])
                    .catch((err) => {
                        console.error(`[KIMI PARALLEL] Scoring failed for ${persona.name}:`, err.message);
                        return {
                            score: 5,
                            reasoning: 'Error during scoring',
                            suggestions: '',
                            visual_analysis: '',
                            dimensions: {
                                uniqueness: 5, clarity: 5, emotional_impact: 5, relevance: 5,
                                memorability: 5, action_motivation: 5, visual_appeal: 5, brand_alignment: 5,
                            },
                            critiques: [],
                        } as AdScoreResult;
                    })
            );
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        console.log(`[KIMI PARALLEL] Scored ${results.length}/${personas.length} personas`);
        onProgress?.(results.length, personas.length);
    }

    return results;
}

// Single scoring for backward compatibility
export async function scoreAdWithVision(
    persona: GeneratedPersona,
    imageUrl: string,
    adDescription: string,
    businessName: string,
    businessDescription: string
): Promise<AdScoreResult> {
    return scoreAdWithVisionWithKey(persona, imageUrl, adDescription, businessName, businessDescription, API_KEYS[0]);
}

export async function analyzeAdImage(imageUrl: string): Promise<string> {
    console.log('[KIMI] Analyzing ad image...');

    const messages: KimiMessage[] = [
        {
            role: 'user',
            content: [
                { type: 'image_url', image_url: { url: imageUrl } },
                { type: 'text', text: 'Briefly describe this advertisement image. What is the product/service? What is the main message? What colors and visual elements are used? Keep it to 2-3 sentences.' }
            ]
        }
    ];

    return await callKimiAPIWithKey(messages, API_KEYS[0]);
}
