import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ cycleId: string }> }
) {
    try {
        const { cycleId } = await params;
        const supabase = createServerClient();

        const { data: personas, error } = await supabase
            .from('personas')
            .select(`
        *,
        votes (*)
      `)
            .eq('cycle_id', cycleId)
            .order('created_at', { ascending: true });

        if (error) {
            console.error('Error fetching personas:', error);
            return NextResponse.json(
                { error: 'Failed to fetch personas' },
                { status: 500 }
            );
        }

        return NextResponse.json(personas);
    } catch (error) {
        console.error('Personas API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
