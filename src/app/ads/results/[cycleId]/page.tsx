import { createServerClient } from '@/lib/supabase';
import { notFound } from 'next/navigation';
import { StaticAdWithScores, AdVote, Persona } from '@/types';

export const dynamic = 'force-dynamic';

interface AdVoteCardProps {
    vote: AdVote & { persona?: Persona };
}

function AdVoteCard({ vote }: AdVoteCardProps) {
    const getScoreColor = (score: number) => {
        if (score >= 7) return 'text-green-400';
        if (score >= 5) return 'text-yellow-400';
        return 'text-red-400';
    };

    const getDimensionColor = (score: number) => {
        if (score >= 7) return 'bg-green-500';
        if (score >= 5) return 'bg-yellow-500';
        return 'bg-red-500';
    };

    const dimensionLabels: Record<string, string> = {
        uniqueness: '✨ Unique',
        clarity: '🔍 Clear',
        emotional_impact: '💭 Emotional',
        relevance: '🎯 Relevant',
        memorability: '🧠 Memorable',
        action_motivation: '🚀 Action',
        visual_appeal: '🎨 Visual',
        brand_alignment: '🏷️ Brand',
    };

    return (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    {vote.persona && (
                        <>
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-sm font-bold">
                                {vote.persona.name.charAt(0)}
                            </div>
                            <div>
                                <p className="text-sm font-medium text-white">{vote.persona.name}</p>
                                <p className="text-xs text-gray-400">{vote.persona.occupation}</p>
                            </div>
                        </>
                    )}
                </div>
                <span className={`text-xl font-bold ${getScoreColor(vote.score)}`}>
                    {vote.score.toFixed(1)}
                </span>
            </div>

            {/* Dimension Bars */}
            {vote.dimensions && (
                <div className="grid grid-cols-2 gap-2 mb-3">
                    {Object.entries(vote.dimensions).map(([key, value]) => (
                        <div key={key} className="flex items-center gap-2">
                            <span className="text-xs text-gray-400 w-20 truncate">{dimensionLabels[key] || key}</span>
                            <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                                <div
                                    className={`h-full ${getDimensionColor(value)}`}
                                    style={{ width: `${value * 10}%` }}
                                />
                            </div>
                            <span className="text-xs text-gray-500 w-4">{value}</span>
                        </div>
                    ))}
                </div>
            )}

            <p className="text-sm text-gray-300 mb-2">{vote.reasoning}</p>
            {vote.suggestions && (
                <p className="text-xs text-green-300">💡 {vote.suggestions}</p>
            )}
        </div>
    );
}

// Dashboard Component - Shows percentage insights
function InsightsDashboard({ ads }: { ads: StaticAdWithScores[] }) {
    // Collect all votes across all ads
    const allVotes = ads.flatMap(ad => ad.votes || []);
    const totalVotes = allVotes.length;

    if (totalVotes === 0) return null;

    // Calculate score distribution
    const highScores = allVotes.filter(v => v.score >= 7).length;
    const medScores = allVotes.filter(v => v.score >= 5 && v.score < 7).length;
    const lowScores = allVotes.filter(v => v.score < 5).length;

    const highPct = Math.round((highScores / totalVotes) * 100);
    const medPct = Math.round((medScores / totalVotes) * 100);
    const lowPct = Math.round((lowScores / totalVotes) * 100);

    // Collect and count critiques
    const critiqueMap: Record<string, number> = {};
    allVotes.forEach(v => {
        (v.critiques || []).forEach((c: string) => {
            const normalized = c.toLowerCase().trim();
            if (normalized.length > 5) {
                critiqueMap[normalized] = (critiqueMap[normalized] || 0) + 1;
            }
        });
    });

    // Sort critiques by frequency
    const topCritiques = Object.entries(critiqueMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([text, count]) => ({
            text: text.charAt(0).toUpperCase() + text.slice(1),
            count,
            pct: Math.round((count / totalVotes) * 100),
        }));

    // Calculate average dimensions across all votes
    const dimensionTotals: Record<string, { sum: number; count: number }> = {};
    allVotes.forEach(v => {
        if (v.dimensions) {
            Object.entries(v.dimensions).forEach(([key, value]: [string, any]) => {
                if (!dimensionTotals[key]) dimensionTotals[key] = { sum: 0, count: 0 };
                dimensionTotals[key].sum += value;
                dimensionTotals[key].count += 1;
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
        visual_appeal: '🎨 Visual',
        brand_alignment: '🏷️ Brand',
    };

    return (
        <section className="mb-12 bg-gradient-to-br from-gray-800/50 to-gray-900/50 border border-gray-700/50 rounded-2xl p-6">
            <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                📊 Insights Dashboard
                <span className="text-sm font-normal text-gray-400">({totalVotes} total votes)</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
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

                {/* Top Critiques */}
                <div className="bg-gray-800/60 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-gray-400 mb-3">Top Critiques</h3>
                    {topCritiques.length > 0 ? (
                        <div className="space-y-3">
                            {topCritiques.map((c, i) => (
                                <div key={i} className="p-2 bg-gray-700/30 rounded-lg">
                                    <p className="text-sm text-gray-300 mb-1">
                                        {c.text}
                                    </p>
                                    <span className="text-xs font-semibold text-red-400">
                                        {c.pct}% said this
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500">No critiques recorded</p>
                    )}
                </div>

                {/* Dimension Averages */}
                <div className="bg-gray-800/60 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-gray-400 mb-3">Average Scores</h3>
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
                </div>
            </div>
        </section>
    );
}

export default async function AdResultsPage({
    params,
    searchParams,
}: {
    params: Promise<{ cycleId: string }>;
    searchParams: Promise<{ business?: string }>;
}) {
    const { cycleId } = await params;
    const { business: businessId } = await searchParams;

    if (!businessId) {
        notFound();
    }

    const supabase = createServerClient();

    // Get ads with votes
    const { data: ads, error: adsError } = await supabase
        .from('static_ads')
        .select(`
            *,
            ad_votes (
                *,
                personas (*)
            )
        `)
        .eq('business_id', businessId);

    if (adsError || !ads) {
        notFound();
    }

    // Calculate scores
    const adsWithScores: StaticAdWithScores[] = ads.map(ad => {
        const votes = ad.ad_votes || [];
        const avgScore = votes.length > 0
            ? votes.reduce((sum: number, v: any) => sum + v.score, 0) / votes.length
            : 0;

        return {
            ...ad,
            average_score: avgScore,
            vote_count: votes.length,
            votes: votes.map((v: any) => ({ ...v, persona: v.personas })),
        };
    });

    // Sort by average score
    const sortedAds = [...adsWithScores].sort((a, b) => b.average_score - a.average_score);

    const getScoreColor = (score: number) => {
        if (score >= 7) return 'text-green-400';
        if (score >= 5) return 'text-yellow-400';
        return 'text-red-400';
    };

    return (
        <div className="max-w-7xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="text-center mb-10">
                <div className="inline-block px-3 py-1 bg-blue-500/20 text-blue-300 text-sm rounded-full mb-4">
                    📷 Ad Testing Results
                </div>
                <h1 className="text-3xl font-bold mb-3">Static Ad Analysis</h1>
                <p className="text-gray-400">
                    {sortedAds.length} ads analyzed with AI vision
                </p>
            </div>

            {/* Insights Dashboard */}
            <InsightsDashboard ads={sortedAds} />

            {/* Ad Rankings */}
            <section className="mb-12">
                <h2 className="text-xl font-semibold mb-6">Ad Rankings</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {sortedAds.map((ad, index) => (
                        <div
                            key={ad.id}
                            className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden"
                        >
                            <div className="relative">
                                <img
                                    src={ad.image_url}
                                    alt={ad.image_name}
                                    className="w-full h-48 object-cover"
                                />
                                <div className="absolute top-3 left-3">
                                    <span className={`px-3 py-1 rounded-full text-sm font-bold ${index === 0 ? 'bg-yellow-500/80 text-yellow-100' :
                                        index === 1 ? 'bg-gray-400/80 text-gray-100' :
                                            index === 2 ? 'bg-orange-600/80 text-orange-100' :
                                                'bg-gray-700/80 text-gray-300'
                                        }`}>
                                        #{index + 1}
                                    </span>
                                </div>
                                <div className="absolute top-3 right-3">
                                    <span className={`px-3 py-1 rounded-full text-lg font-bold bg-black/60 ${getScoreColor(ad.average_score)}`}>
                                        {ad.average_score.toFixed(1)}
                                    </span>
                                </div>
                            </div>
                            <div className="p-4">
                                <h3 className="font-medium text-white truncate">{ad.image_name}</h3>
                                <p className="text-sm text-gray-400">{ad.vote_count} persona votes</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Detailed Feedback */}
            <section>
                <h2 className="text-xl font-semibold mb-6">Detailed Feedback</h2>
                {sortedAds.map((ad) => (
                    <div key={ad.id} className="mb-10 bg-gray-800/20 border border-gray-700/30 rounded-2xl p-6">
                        <div className="flex items-start gap-6 mb-6">
                            <img
                                src={ad.image_url}
                                alt={ad.image_name}
                                className="w-32 h-32 object-cover rounded-xl"
                            />
                            <div className="flex-1">
                                <h3 className="text-lg font-semibold text-white mb-2">
                                    {ad.image_name}
                                </h3>
                                <div className="flex items-center gap-4">
                                    <span className={`text-2xl font-bold ${getScoreColor(ad.average_score)}`}>
                                        {ad.average_score.toFixed(2)}/10
                                    </span>
                                    <span className="text-gray-400">
                                        {ad.vote_count} votes
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {ad.votes.map((vote: any) => (
                                <AdVoteCard key={vote.id} vote={vote} />
                            ))}
                        </div>
                        <p className="text-sm text-gray-500 mt-4 text-center">
                            Showing all {ad.votes.length} persona votes
                        </p>
                    </div>
                ))}
            </section>
        </div>
    );
}
