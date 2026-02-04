import { GeneratedPersona, ScoreResult } from '@/types';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

// All available API keys for parallel processing
const API_KEYS = [
    process.env.NVIDIA_API_KEY,
    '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',
    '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',
    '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',
    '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',
].filter(Boolean) as string[];

console.log(`[NVIDIA PARALLEL] Initialized with ${API_KEYS.length} API keys`);

interface NvidiaMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

// Call API with a specific key
async function callNvidiaAPIWithKey(messages: NvidiaMessage[], apiKey: string): Promise<string> {
    const response = await fetch(NVIDIA_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: 'meta/llama-3.1-70b-instruct',
            messages,
            temperature: 0.1, // LOW temperature for consistent, deterministic scoring
            max_tokens: 2048,
        }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`NVIDIA API error: ${response.status} - ${error.slice(0, 100)}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

function extractJSON(text: string): string {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        return jsonMatch[0];
    }
    throw new Error('No JSON found in response');
}

// Generate a single persona with a specific key
async function generatePersonaWithKey(
    businessName: string,
    businessDescription: string,
    targetAudience: string,
    location: string,
    apiKey: string
): Promise<GeneratedPersona> {
    const systemPrompt = `You are a demographic persona generator for market research. 
You create detailed, realistic personas that could potentially be interested in businesses.
Always respond with valid JSON only, no additional text.`;

    const userPrompt = `Generate a detailed, unique persona for this business:

Business: ${businessName}
Description: ${businessDescription}
Target Audience: ${targetAudience}
Location: ${location}

Create a realistic person who might encounter this business. They should have varied demographics - not everyone will be a perfect customer.

Respond ONLY with this JSON structure:
{
  "name": "Full Name",
  "age": 25,
  "gender": "Male/Female/Non-binary",
  "occupation": "Job Title",
  "income_level": "Low/Medium/High/Very High",
  "education": "High School/Bachelor's/Master's/PhD",
  "location": "City, Country",
  "interests": ["interest1", "interest2", "interest3"],
  "pain_points": ["pain1", "pain2"],
  "buying_behaviors": ["behavior1", "behavior2"],
  "personality_summary": "2-3 sentence description of their personality, values, and lifestyle"
}`;

    const response = await callNvidiaAPIWithKey([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
    ], apiKey);

    const jsonStr = extractJSON(response);
    return JSON.parse(jsonStr) as GeneratedPersona;
}

// Score a single hook with a specific key
async function scoreHookWithKey(
    persona: GeneratedPersona,
    hookText: string,
    businessName: string,
    businessDescription: string,
    apiKey: string
): Promise<ScoreResult> {
    const systemPrompt = `You are ${persona.name}, a ${persona.age}-year-old ${persona.occupation} living in ${persona.location}.

Your profile:
- Gender: ${persona.gender}
- Income: ${persona.income_level}
- Education: ${persona.education}
- Interests: ${persona.interests.join(', ')}
- Pain Points: ${persona.pain_points.join(', ')}
- Buying Behaviors: ${persona.buying_behaviors.join(', ')}
- Personality: ${persona.personality_summary}

You are a critical evaluator of marketing. Be brutally honest.
Always respond with valid JSON only, no additional text.`;

    const userPrompt = `You encountered this marketing hook for "${businessName}" (${businessDescription}):

"${hookText}"

Evaluate this hook CRITICALLY on these dimensions (0-10 each):

1. UNIQUENESS: Is it generic or truly original?
2. CLARITY: Is the message crystal clear?
3. EMOTIONAL IMPACT: Does it trigger any emotion?
4. RELEVANCE: How relevant is this to YOUR needs?
5. MEMORABILITY: Will you remember this later?
6. ACTION MOTIVATION: Does it make you want to take action?

Respond ONLY with this JSON:
{
  "score": 6.5,
  "dimensions": {
    "uniqueness": 4,
    "clarity": 7,
    "emotional_impact": 3,
    "relevance": 5,
    "memorability": 2,
    "action_motivation": 4
  },
  "critiques": ["critique1", "critique2"],
  "reasoning": "Brief explanation",
  "suggestions": "What would make this work for you"
}`;

    const response = await callNvidiaAPIWithKey([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
    ], apiKey);

    const jsonStr = extractJSON(response);
    const result = JSON.parse(jsonStr);

    return {
        score: parseFloat(result.score) || 0,
        reasoning: result.reasoning || '',
        suggestions: result.suggestions || '',
        dimensions: {
            uniqueness: result.dimensions?.uniqueness || 5,
            clarity: result.dimensions?.clarity || 5,
            emotional_impact: result.dimensions?.emotional_impact || 5,
            relevance: result.dimensions?.relevance || 5,
            memorability: result.dimensions?.memorability || 5,
            action_motivation: result.dimensions?.action_motivation || 5,
        },
        critiques: result.critiques || [],
    };
}

// PARALLEL PERSONA GENERATION - Generate N personas using all keys simultaneously
export async function generatePersonasParallel(
    businessName: string,
    businessDescription: string,
    targetAudience: string,
    location: string,
    count: number,
    onProgress?: (completed: number, total: number) => void
): Promise<GeneratedPersona[]> {
    console.log(`[PARALLEL] Generating ${count} personas with ${API_KEYS.length} keys`);

    const personas: GeneratedPersona[] = [];
    const batchSize = API_KEYS.length; // Process this many at once

    for (let i = 0; i < count; i += batchSize) {
        const batchCount = Math.min(batchSize, count - i);
        const batchPromises: Promise<GeneratedPersona>[] = [];

        for (let j = 0; j < batchCount; j++) {
            const keyIndex = j % API_KEYS.length;
            batchPromises.push(
                generatePersonaWithKey(businessName, businessDescription, targetAudience, location, API_KEYS[keyIndex])
                    .catch((err) => {
                        console.error(`[PARALLEL] Persona generation failed:`, err.message);
                        // Return a fallback persona on error
                        return {
                            name: `Persona ${i + j + 1}`,
                            age: 30,
                            gender: 'Unknown',
                            occupation: 'Professional',
                            income_level: 'Medium',
                            education: "Bachelor's",
                            location: location,
                            interests: ['general'],
                            pain_points: ['unknown'],
                            buying_behaviors: ['research-oriented'],
                            personality_summary: 'A typical consumer.',
                        } as GeneratedPersona;
                    })
            );
        }

        const batchResults = await Promise.all(batchPromises);
        personas.push(...batchResults);

        console.log(`[PARALLEL] Generated ${personas.length}/${count} personas`);
        onProgress?.(personas.length, count);
    }

    return personas;
}

// PARALLEL HOOK SCORING - Score hook against N personas simultaneously
export async function scoreHookParallel(
    personas: GeneratedPersona[],
    hookText: string,
    businessName: string,
    businessDescription: string,
    onProgress?: (completed: number, total: number) => void
): Promise<ScoreResult[]> {
    console.log(`[PARALLEL] Scoring hook against ${personas.length} personas with ${API_KEYS.length} keys`);

    const results: ScoreResult[] = [];
    const batchSize = API_KEYS.length; // Process this many at once

    for (let i = 0; i < personas.length; i += batchSize) {
        const batchPersonas = personas.slice(i, i + batchSize);
        const batchPromises: Promise<ScoreResult>[] = [];

        batchPersonas.forEach((persona, j) => {
            const keyIndex = j % API_KEYS.length;
            batchPromises.push(
                scoreHookWithKey(persona, hookText, businessName, businessDescription, API_KEYS[keyIndex])
                    .catch((err) => {
                        console.error(`[PARALLEL] Scoring failed for ${persona.name}:`, err.message);
                        // Return a fallback score on error
                        return {
                            score: 5,
                            reasoning: 'Error during scoring',
                            suggestions: '',
                            dimensions: {
                                uniqueness: 5,
                                clarity: 5,
                                emotional_impact: 5,
                                relevance: 5,
                                memorability: 5,
                                action_motivation: 5,
                            },
                            critiques: [],
                        } as ScoreResult;
                    })
            );
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        console.log(`[PARALLEL] Scored ${results.length}/${personas.length} personas`);
        onProgress?.(results.length, personas.length);
    }

    return results;
}

// Export single versions for backward compatibility
export async function generatePersona(
    businessName: string,
    businessDescription: string,
    targetAudience: string,
    location: string
): Promise<GeneratedPersona> {
    return generatePersonaWithKey(businessName, businessDescription, targetAudience, location, API_KEYS[0]);
}

export { generatePersonaWithKey as generatePersonaSingle };


export async function scoreHook(
    persona: GeneratedPersona,
    hookText: string,
    businessName: string,
    businessDescription: string
): Promise<ScoreResult> {
    return scoreHookWithKey(persona, hookText, businessName, businessDescription, API_KEYS[0]);
}
