import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { CreateBusinessRequest } from '@/types';

export async function POST(request: NextRequest) {
    try {
        const body: CreateBusinessRequest = await request.json();
        const { name, description, target_audience, location } = body;

        if (!name || !description || !target_audience || !location) {
            return NextResponse.json(
                { error: 'All fields are required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        const { data, error } = await supabase
            .from('businesses')
            .insert({
                name,
                description,
                target_audience,
                location,
            })
            .select()
            .single();

        if (error) {
            console.error('Error creating business:', error);
            return NextResponse.json(
                { error: 'Failed to create business' },
                { status: 500 }
            );
        }

        return NextResponse.json(data);
    } catch (error) {
        console.error('Business API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}

export async function GET() {
    try {
        const supabase = createServerClient();

        const { data, error } = await supabase
            .from('businesses')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching businesses:', error);
            return NextResponse.json(
                { error: 'Failed to fetch businesses' },
                { status: 500 }
            );
        }

        return NextResponse.json(data);
    } catch (error) {
        console.error('Business API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
