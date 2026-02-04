import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ businessId: string }> }
) {
    try {
        const { businessId } = await params;
        const supabase = createServerClient();

        const { data, error } = await supabase
            .from('hooks')
            .select('*')
            .eq('business_id', businessId)
            .order('display_order', { ascending: true });

        if (error) {
            console.error('Error fetching hooks:', error);
            return NextResponse.json(
                { error: 'Failed to fetch hooks' },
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
