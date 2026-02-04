'use client';

import { Vote, Persona } from '@/types';

interface VoteCardProps {
    vote: Vote & {
        persona?: Persona;
    };
}

export default function VoteCard({ vote }: VoteCardProps) {
    const getScoreColor = (score: number) => {
        if (score >= 8) return 'text-green-400';
        if (score >= 6) return 'text-yellow-400';
        if (score >= 4) return 'text-orange-400';
        return 'text-red-400';
    };

    const getScoreBg = (score: number) => {
        if (score >= 8) return 'bg-green-500/20';
        if (score >= 6) return 'bg-yellow-500/20';
        if (score >= 4) return 'bg-orange-500/20';
        return 'bg-red-500/20';
    };

    const getDimensionColor = (score: number) => {
        if (score >= 7) return 'bg-green-500';
        if (score >= 5) return 'bg-yellow-500';
        if (score >= 3) return 'bg-orange-500';
        return 'bg-red-500';
    };

    const dimensionLabels = {
        uniqueness: { label: 'Uniqueness', emoji: '✨' },
        clarity: { label: 'Clarity', emoji: '🔍' },
        emotional_impact: { label: 'Emotional Impact', emoji: '💭' },
        relevance: { label: 'Relevance', emoji: '🎯' },
        memorability: { label: 'Memorability', emoji: '🧠' },
        action_motivation: { label: 'Action Motivation', emoji: '🚀' },
    };

    return (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4">
            {/* Header with Persona & Score */}
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    {vote.persona && (
                        <>
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-sm font-bold">
                                {vote.persona.name.charAt(0)}
                            </div>
                            <div>
                                <p className="text-sm font-medium text-white">{vote.persona.name}</p>
                                <p className="text-xs text-gray-400">{vote.persona.age}yo {vote.persona.occupation}</p>
                            </div>
                        </>
                    )}
                </div>
                <div className={`px-3 py-1 rounded-full ${getScoreBg(vote.score)}`}>
                    <span className={`text-lg font-bold ${getScoreColor(vote.score)}`}>
                        {vote.score.toFixed(1)}
                    </span>
                    <span className="text-gray-400 text-sm">/10</span>
                </div>
            </div>

            {/* Dimension Bars */}
            {vote.dimensions && (
                <div className="mb-4 space-y-2">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Scoring Breakdown</p>
                    <div className="grid grid-cols-2 gap-2">
                        {(Object.entries(vote.dimensions) as [keyof typeof dimensionLabels, number][]).map(([key, value]) => (
                            <div key={key} className="flex items-center gap-2">
                                <span className="text-xs w-4">{dimensionLabels[key]?.emoji}</span>
                                <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full ${getDimensionColor(value)} transition-all`}
                                        style={{ width: `${value * 10}%` }}
                                    />
                                </div>
                                <span className="text-xs text-gray-400 w-4">{value}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Critiques */}
            {vote.critiques && vote.critiques.length > 0 && (
                <div className="mb-3">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">⚠️ Critiques</p>
                    <div className="flex flex-wrap gap-1.5">
                        {vote.critiques.map((critique, i) => (
                            <span key={i} className="px-2 py-1 text-xs bg-red-500/20 text-red-300 rounded-lg">
                                {critique}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Reasoning */}
            <div className="mb-3">
                <p className="text-xs text-gray-500 mb-1">💬 Reasoning</p>
                <p className="text-sm text-gray-300">{vote.reasoning}</p>
            </div>

            {/* Suggestions */}
            {vote.suggestions && (
                <div className="pt-3 border-t border-gray-700/50">
                    <p className="text-xs text-gray-500 mb-1">💡 Suggestion</p>
                    <p className="text-sm text-green-300">{vote.suggestions}</p>
                </div>
            )}
        </div>
    );
}
