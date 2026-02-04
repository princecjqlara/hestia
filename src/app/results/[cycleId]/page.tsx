import { createServerClient } from '@/lib/supabase';
import { notFound } from 'next/navigation';
import PersonaCard from '@/components/PersonaCard';
import PersonasGrid from '@/components/PersonasGrid';
import VoteCard from '@/components/VoteCard';
import HookReconstructor from '@/components/HookReconstructor';
import { CycleResults, Hook, HookWithScores } from '@/types';

export const dynamic = 'force-dynamic';

// Insights Dashboard Component for Hook Results
function HookInsightsDashboard({ hooks, totalVotes }: { hooks: HookWithScores[]; totalVotes: number }) {
    if (!hooks || hooks.length === 0 || totalVotes === 0) return null;

    // Collect all votes across all hooks
    const allVotes = hooks.flatMap(h => h.votes || []);

    // Calculate score distribution
    const highScores = allVotes.filter(v => v.score >= 7).length;
    const medScores = allVotes.filter(v => v.score >= 5 && v.score < 7).length;
    const lowScores = allVotes.filter(v => v.score < 5).length;

    const highPct = Math.round((highScores / totalVotes) * 100);
    const medPct = Math.round((medScores / totalVotes) * 100);
    const lowPct = Math.round((lowScores / totalVotes) * 100);

    // Collect common suggestions/feedback themes
    const suggestionThemes: Record<string, number> = {};
    allVotes.forEach(v => {
        if (v.suggestions) {
            // Extract key themes from suggestions
            const text = v.suggestions.toLowerCase();
            if (text.includes('specific') || text.includes('detail')) {
                suggestionThemes['More specific details'] = (suggestionThemes['More specific details'] || 0) + 1;
            }
            if (text.includes('benefit') || text.includes('value')) {
                suggestionThemes['Highlight benefits'] = (suggestionThemes['Highlight benefits'] || 0) + 1;
            }
            if (text.includes('emotional') || text.includes('feel')) {
                suggestionThemes['More emotional appeal'] = (suggestionThemes['More emotional appeal'] || 0) + 1;
            }
            if (text.includes('price') || text.includes('cost') || text.includes('discount')) {
                suggestionThemes['Include pricing/offers'] = (suggestionThemes['Include pricing/offers'] || 0) + 1;
            }
            if (text.includes('trust') || text.includes('testimonial') || text.includes('proof')) {
                suggestionThemes['Add social proof'] = (suggestionThemes['Add social proof'] || 0) + 1;
            }
            if (text.includes('unique') || text.includes('different') || text.includes('stand out')) {
                suggestionThemes['Be more unique'] = (suggestionThemes['Be more unique'] || 0) + 1;
            }
            if (text.includes('action') || text.includes('cta') || text.includes('call to')) {
                suggestionThemes['Stronger CTA'] = (suggestionThemes['Stronger CTA'] || 0) + 1;
            }
        }
    });

    // Sort themes by frequency
    const topThemes = Object.entries(suggestionThemes)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([text, count]) => ({
            text,
            count,
            pct: Math.round((count / totalVotes) * 100),
        }));

    // Calculate average dimensions if available
    const dimensionTotals: Record<string, { sum: number; count: number }> = {};
    allVotes.forEach(v => {
        if (v.dimensions) {
            Object.entries(v.dimensions).forEach(([key, value]: [string, any]) => {
                if (typeof value === 'number') {
                    if (!dimensionTotals[key]) dimensionTotals[key] = { sum: 0, count: 0 };
                    dimensionTotals[key].sum += value;
                    dimensionTotals[key].count += 1;
                }
            });
        }
    });

    const avgDimensions = Object.entries(dimensionTotals).map(([key, { sum, count }]) => ({
        key,
        avg: (sum / count).toFixed(1),
    }));

    const dimensionLabels: Record<string, string> = {
        uniqueness: '✨ Uniqueness',
        clarity: '🔍 Clarity',
        emotional_impact: '💭 Emotional',
        relevance: '🎯 Relevance',
        memorability: '🧠 Memorable',
        action_motivation: '🚀 Action',
    };

    return (
        <section className="mb-12 bg-gradient-to-br from-gray-800/50 to-gray-900/50 border border-gray-700/50 rounded-2xl p-6">
            <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                📊 Insights Dashboard
                <span className="text-sm font-normal text-gray-400">({totalVotes} total votes)</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Score Distribution */}
                <div className="bg-gray-800/60 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-gray-400 mb-3">Score Distribution</h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-green-400">👍 Loved it (7-10)</span>
                            <span className="text-xl font-bold text-green-400">{highPct}%</span>
                        </div>
                        <div className="w-full h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div className="h-full bg-green-500" style={{ width: `${highPct}%` }} />
                        </div>

                        <div className="flex items-center justify-between">
                            <span className="text-yellow-400">🤔 Mixed (5-7)</span>
                            <span className="text-xl font-bold text-yellow-400">{medPct}%</span>
                        </div>
                        <div className="w-full h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div className="h-full bg-yellow-500" style={{ width: `${medPct}%` }} />
                        </div>

                        <div className="flex items-center justify-between">
                            <span className="text-red-400">👎 Didn't like (0-5)</span>
                            <span className="text-xl font-bold text-red-400">{lowPct}%</span>
                        </div>
                        <div className="w-full h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div className="h-full bg-red-500" style={{ width: `${lowPct}%` }} />
                        </div>
                    </div>
                </div>

                {/* Top Improvement Suggestions */}
                <div className="bg-gray-800/60 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-gray-400 mb-3">Common Suggestions</h3>
                    {topThemes.length > 0 ? (
                        <div className="space-y-3">
                            {topThemes.map((theme, i) => (
                                <div key={i} className="p-2 bg-gray-700/30 rounded-lg">
                                    <p className="text-sm text-gray-300 mb-1">
                                        {theme.text}
                                    </p>
                                    <span className="text-xs font-semibold text-purple-400">
                                        {theme.pct}% want this
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500">No common themes found</p>
                    )}
                </div>

                {/* Dimension Averages */}
                <div className="bg-gray-800/60 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-gray-400 mb-3">Average Scores</h3>
                    {avgDimensions.length > 0 ? (
                        <div className="space-y-2">
                            {avgDimensions.map(d => (
                                <div key={d.key} className="flex items-center justify-between">
                                    <span className="text-sm text-gray-300">{dimensionLabels[d.key] || d.key}</span>
                                    <span className={`text-sm font-bold ${parseFloat(d.avg) >= 7 ? 'text-green-400' :
                                        parseFloat(d.avg) >= 5 ? 'text-yellow-400' : 'text-red-400'
                                        }`}>
                                        {d.avg}/10
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500">No dimension data</p>
                    )}
                </div>
            </div>
        </section>
    );
}

export default async function ResultsPage({
    params,
}: {
    params: Promise<{ cycleId: string }>;
}) {
    const { cycleId } = await params;

    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/results/${cycleId}`, {
        cache: 'no-store',
    });

    if (!response.ok) {
        notFound();
    }

    const results: CycleResults = await response.json();
    const { cycle, personas, hooks, total_votes } = results;

    // Sort hooks by average score
    const sortedHooks = [...(hooks || [])].sort((a, b) => (b.average_score || 0) - (a.average_score || 0));

    const getScoreColor = (score: number) => {
        if (score >= 8) return 'text-green-400';
        if (score >= 6) return 'text-yellow-400';
        if (score >= 4) return 'text-orange-400';
        return 'text-red-400';
    };

    const getScoreBg = (score: number) => {
        if (score >= 8) return 'from-green-500/20 to-green-500/5';
        if (score >= 6) return 'from-yellow-500/20 to-yellow-500/5';
        if (score >= 4) return 'from-orange-500/20 to-orange-500/5';
        return 'from-red-500/20 to-red-500/5';
    };

    return (
        <div className="max-w-7xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="text-center mb-10">
                <div className="inline-block px-3 py-1 bg-green-500/20 text-green-300 text-sm rounded-full mb-4">
                    ✓ Testing Complete
                </div>
                <h1 className="text-3xl font-bold mb-3">Hook Testing Results</h1>
                <p className="text-gray-400">
                    {personas?.length || 0} personas scored {hooks?.length || 0} hooks with {total_votes} total votes
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10">
                <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">Total Personas</p>
                    <p className="text-3xl font-bold text-purple-400">{personas?.length || 0}</p>
                </div>
                <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">Hooks Tested</p>
                    <p className="text-3xl font-bold text-pink-400">{hooks?.length || 0}</p>
                </div>
                <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">Total Votes</p>
                    <p className="text-3xl font-bold text-blue-400">{total_votes}</p>
                </div>
                <a
                    href={`/ads/${cycle.business_id}`}
                    className="bg-gradient-to-r from-purple-600/30 to-pink-600/30 border border-purple-500/50 hover:border-purple-400 rounded-xl p-5 transition-colors group"
                >
                    <p className="text-sm text-gray-400 mb-1 group-hover:text-purple-300">New Feature</p>
                    <p className="text-xl font-bold text-white flex items-center gap-2">
                        📷 Test Static Ads
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Use same personas →</p>
                </a>
            </div>

            {/* Insights Dashboard */}
            <HookInsightsDashboard hooks={sortedHooks} totalVotes={total_votes} />

            {/* Hook Rankings */}
            <section className="mb-12">
                <h2 className="text-xl font-semibold mb-6">Hook Rankings</h2>
                <div className="space-y-4">
                    {sortedHooks.map((hook, index) => (
                        <div
                            key={hook.id}
                            className={`bg-gradient-to-r ${getScoreBg(hook.average_score)} border border-gray-700/50 rounded-xl p-5`}
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-start gap-4">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${index === 0 ? 'bg-yellow-500/20 text-yellow-400' :
                                        index === 1 ? 'bg-gray-400/20 text-gray-300' :
                                            index === 2 ? 'bg-orange-600/20 text-orange-400' :
                                                'bg-gray-700/50 text-gray-400'
                                        }`}>
                                        #{index + 1}
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-lg text-white mb-2">&quot;{hook.hook_text}&quot;</p>
                                        <p className="text-sm text-gray-400">
                                            {hook.vote_count} votes
                                        </p>
                                    </div>
                                </div>
                                <div className={`text-3xl font-bold ${getScoreColor(hook.average_score)}`}>
                                    {hook.average_score?.toFixed(2) || '0.00'}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Detailed Votes by Hook with Reconstruction */}
            <section className="mb-12">
                <h2 className="text-xl font-semibold mb-6">Detailed Feedback & Hook Reconstruction</h2>
                {sortedHooks.map((hook) => (
                    <div key={hook.id} className="mb-10 bg-gray-800/20 border border-gray-700/30 rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-medium text-purple-300 max-w-xl">
                                &quot;{hook.hook_text}&quot;
                            </h3>
                            <span className={`text-lg font-bold ${getScoreColor(hook.average_score)}`}>
                                Avg: {hook.average_score?.toFixed(2)}
                            </span>
                        </div>

                        {/* Persona Feedback Grid - Show ALL votes */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {hook.votes?.map((vote: any) => (
                                <VoteCard key={vote.id} vote={vote} />
                            ))}
                        </div>
                        <p className="text-sm text-gray-500 mt-4 text-center">
                            Showing all {hook.votes?.length || 0} persona votes
                        </p>

                        {/* Hook Reconstruction Section */}
                        {total_votes > 0 && (
                            <HookReconstructor
                                hookId={hook.id}
                                originalHook={hook.hook_text}
                                cycleId={cycleId}
                            />
                        )}
                    </div>
                ))}
            </section>

            {/* Personas Grid */}
            <section>
                <h2 className="text-xl font-semibold mb-6">Generated Personas ({personas?.length || 0})</h2>
                {personas && personas.length > 0 ? (
                    <PersonasGrid personas={personas} />
                ) : (
                    <p className="text-gray-500 text-center py-8">No personas generated</p>
                )}
            </section>
        </div>
    );
}
