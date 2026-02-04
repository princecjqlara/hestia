import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { CreateHooksRequest } from '@/types';

export async function POST(request: NextRequest) {
    try {
        const body: CreateHooksRequest = await request.json();
        const { business_id, hooks } = body;

        if (!business_id || !hooks || hooks.length === 0) {
            return NextResponse.json(
                { error: 'Business ID and at least one hook are required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Insert all hooks with display order
        const hookRecords = hooks.map((hook_text, index) => ({
            business_id,
            hook_text,
            display_order: index,
        }));

        const { data, error } = await supabase
            .from('hooks')
            .insert(hookRecords)
            .select();

        if (error) {
            console.error('Error creating hooks:', error);
            return NextResponse.json(
                { error: 'Failed to create hooks' },
                { status: 500 }
            );
        }

        return NextResponse.json(data);
    } catch (error) {
        console.error('Hooks API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
