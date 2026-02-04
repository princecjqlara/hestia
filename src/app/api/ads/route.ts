import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const businessId = formData.get('business_id') as string;
        const description = formData.get('description') as string;

        if (!file || !businessId) {
            return NextResponse.json(
                { error: 'File and business_id are required' },
                { status: 400 }
            );
        }

        // Check file type
        if (!file.type.startsWith('image/')) {
            return NextResponse.json(
                { error: 'Only image files are allowed' },
                { status: 400 }
            );
        }

        // Check file size (max 5MB for base64)
        if (file.size > 5 * 1024 * 1024) {
            return NextResponse.json(
                { error: 'File size must be less than 5MB' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        // Convert to base64 data URL
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const base64 = buffer.toString('base64');
        const dataUrl = `data:${file.type};base64,${base64}`;

        console.log('[AD UPLOAD] Converting to base64:', file.name, 'Size:', file.size);

        // Save ad record with base64 URL
        const { data: ad, error: adError } = await supabase
            .from('static_ads')
            .insert({
                business_id: businessId,
                image_url: dataUrl,
                image_name: file.name,
                description: description || null,
            })
            .select()
            .single();

        if (adError) {
            console.error('[AD UPLOAD] Database error:', adError);
            return NextResponse.json(
                { error: 'Failed to save ad record: ' + adError.message },
                { status: 500 }
            );
        }

        console.log('[AD UPLOAD] Uploaded:', file.name);

        return NextResponse.json({
            success: true,
            ad,
        });
    } catch (error) {
        console.error('[AD UPLOAD] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// Get all ads for a business
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const businessId = searchParams.get('business_id');

        if (!businessId) {
            return NextResponse.json(
                { error: 'business_id is required' },
                { status: 400 }
            );
        }

        const supabase = createServerClient();

        const { data: ads, error } = await supabase
            .from('static_ads')
            .select('*')
            .eq('business_id', businessId)
            .order('display_order', { ascending: true });

        if (error) {
            return NextResponse.json(
                { error: 'Failed to fetch ads' },
                { status: 500 }
            );
        }

        return NextResponse.json({ ads });
    } catch (error) {
        console.error('[ADS] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
