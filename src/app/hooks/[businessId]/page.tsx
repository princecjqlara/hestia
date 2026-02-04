import HookEditor from '@/components/HookEditor';
import { createServerClient } from '@/lib/supabase';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function HooksPage({
    params,
}: {
    params: Promise<{ businessId: string }>;
}) {
    const { businessId } = await params;
    const supabase = createServerClient();

    const { data: business, error } = await supabase
        .from('businesses')
        .select('*')
        .eq('id', businessId)
        .single();

    if (error || !business) {
        notFound();
    }

    return (
        <div className="max-w-2xl mx-auto px-4 py-12">
            <div className="text-center mb-10">
                <div className="inline-block px-3 py-1 bg-purple-500/20 text-purple-300 text-sm rounded-full mb-4">
                    {business.name}
                </div>
                <h1 className="text-3xl font-bold mb-3">Add your marketing hooks</h1>
                <p className="text-gray-400">
                    Enter the hooks, taglines, or ad copy you want to test. Add as many as you&apos;d like to compare.
                </p>
            </div>

            <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-6 md:p-8">
                <HookEditor businessId={businessId} />
            </div>
        </div>
    );
}
