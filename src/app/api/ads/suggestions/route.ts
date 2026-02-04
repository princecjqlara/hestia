import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const query = searchParams.get('q')?.toLowerCase().trim() || '';

        if (query.length < 2) {
            return NextResponse.json({ suggestions: [] });
        }

        const supabase = createServerClient();

        // Get personas with their attributes
        const { data: personas } = await supabase
            .from('personas')
            .select('occupation, interests, income_level, location');

        if (!personas || personas.length === 0) {
            return NextResponse.json({ suggestions: [] });
        }

        const allKeywords = new Set<string>();

        // Extract keywords from persona attributes
        personas.forEach((p: any) => {
            // Add occupation
            if (p.occupation) {
                allKeywords.add(p.occupation.toLowerCase());
            }
            // Add income level
            if (p.income_level) {
                allKeywords.add(p.income_level.toLowerCase());
            }
            // Add location
            if (p.location) {
                allKeywords.add(p.location.toLowerCase());
            }
            // Add interests
            (p.interests || []).forEach((interest: string) => {
                allKeywords.add(interest.toLowerCase());
            });
        });

        // Filter and sort suggestions
        const suggestions = Array.from(allKeywords)
            .filter(keyword => keyword.length > 2)
            .filter(keyword => keyword.includes(query) || query.split(' ').some(q => keyword.includes(q)))
            .sort((a, b) => {
                const aStarts = a.startsWith(query) ? 0 : 1;
                const bStarts = b.startsWith(query) ? 0 : 1;
                if (aStarts !== bStarts) return aStarts - bStarts;
                return a.length - b.length;
            })
            .slice(0, 10);

        return NextResponse.json({
            suggestions,
        });
    } catch (error) {
        console.error('[SUGGESTIONS] Error:', error);
        return NextResponse.json({ suggestions: [] });
    }
}
