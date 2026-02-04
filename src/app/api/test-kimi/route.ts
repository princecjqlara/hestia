import { NextResponse } from 'next/server';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const API_KEY = process.env.NVIDIA_API_KEY;

// Best vision models for ad analysis
const VISION_MODELS = [
    'google/gemma-3-27b-it',
    'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
    'mistralai/mistral-small-3.1-24b-instruct-2503',
    'google/paligemma',
    'nvidia/cosmos-nemotron-34b',
];

// Tiny 1x1 red pixel as base64
const TEST_IMAGE_BASE64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX/p+pAAAAABJRU5ErkJggg==';

async function testVisionModel(modelName: string) {
    const startTime = Date.now();

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        const response = await fetch(NVIDIA_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`,
            },
            body: JSON.stringify({
                model: modelName,
                messages: [{
                    role: 'user',
                    content: [
                        { type: 'image_url', image_url: { url: TEST_IMAGE_BASE64 } },
                        { type: 'text', text: 'What color is this image? One word.' }
                    ]
                }],
                max_tokens: 20,
                temperature: 0.3,
            }),
            signal: controller.signal,
        });

        clearTimeout(timeout);
        const elapsed = Date.now() - startTime;

        if (!response.ok) {
            const error = await response.text();
            return { model: modelName, working: false, time_ms: elapsed, error: error.slice(0, 100) };
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || 'No response';

        return { model: modelName, working: true, time_ms: elapsed, response: content.slice(0, 50) };
    } catch (error: any) {
        const elapsed = Date.now() - startTime;
        if (error.name === 'AbortError') {
            return { model: modelName, working: false, time_ms: elapsed, error: 'TIMEOUT (>15s)' };
        }
        return { model: modelName, working: false, time_ms: elapsed, error: String(error).slice(0, 80) };
    }
}

export async function GET() {
    console.log('[VISION TEST] Testing', VISION_MODELS.length, 'models...');

    // Test all in parallel for speed
    const results = await Promise.all(VISION_MODELS.map(m => testVisionModel(m)));

    const workingModels = results.filter(r => r.working);
    const fastest = workingModels.length > 0
        ? workingModels.reduce((a, b) => a.time_ms < b.time_ms ? a : b)
        : null;

    return NextResponse.json({
        results,
        fastest: fastest ? `${fastest.model} (${fastest.time_ms}ms)` : 'None working',
    });
}
