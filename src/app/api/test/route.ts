import { NextResponse } from 'next/server';
import { generatePersona } from '@/lib/nvidia';

export async function GET() {
    try {
        console.log('[TEST] Testing NVIDIA API...');

        const persona = await generatePersona(
            'Test Coffee Shop',
            'A cozy local coffee shop serving specialty drinks',
            'Coffee lovers aged 25-45',
            'New York, USA'
        );

        return NextResponse.json({
            success: true,
            persona,
        });
    } catch (error) {
        console.error('[TEST] Error:', error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            { status: 500 }
        );
    }
}
