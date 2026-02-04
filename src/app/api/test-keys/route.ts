import { NextResponse } from 'next/server';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

const API_KEYS = [
    process.env.NVIDIA_API_KEY,
    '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',
    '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',
    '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',
    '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',
].filter(Boolean);

async function testApiKey(key: string, index: number): Promise<{ index: number; key: string; working: boolean; error?: string }> {
    const maskedKey = key.slice(0, 10) + '...' + key.slice(-5);

    try {
        const response = await fetch(NVIDIA_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${key}`,
            },
            body: JSON.stringify({
                model: 'meta/llama-3.1-70b-instruct',
                messages: [
                    { role: 'user', content: 'Say "OK" only' }
                ],
                max_tokens: 10,
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            return { index, key: maskedKey, working: false, error: `HTTP ${response.status}: ${error.slice(0, 100)}` };
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '';

        return { index, key: maskedKey, working: true };
    } catch (error) {
        return { index, key: maskedKey, working: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

export async function GET() {
    console.log('[API TEST] Testing', API_KEYS.length, 'API keys...');

    // Test all keys in parallel
    const results = await Promise.all(
        API_KEYS.map((key, index) => testApiKey(key!, index))
    );

    const workingKeys = results.filter(r => r.working);
    const failedKeys = results.filter(r => !r.working);

    console.log('[API TEST] Results:', {
        total: results.length,
        working: workingKeys.length,
        failed: failedKeys.length,
    });

    return NextResponse.json({
        total_keys: API_KEYS.length,
        working_keys: workingKeys.length,
        failed_keys: failedKeys.length,
        results,
    });
}
