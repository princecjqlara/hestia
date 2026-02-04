'use client';

import { useState } from 'react';
import { Persona } from '@/types';

interface PersonaCardProps {
    persona: Persona;
}

export default function PersonaCard({ persona }: PersonaCardProps) {
    const [expanded, setExpanded] = useState(false);

    const getAvatarColor = (name: string) => {
        const colors = [
            'from-purple-500 to-pink-500',
            'from-blue-500 to-cyan-500',
            'from-green-500 to-teal-500',
            'from-orange-500 to-red-500',
            'from-indigo-500 to-purple-500',
        ];
        const index = name.charCodeAt(0) % colors.length;
        return colors[index];
    };

    return (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 hover:border-purple-500/50 transition-all">
            {/* Header */}
            <div className="flex items-start gap-3">
                <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${getAvatarColor(persona.name)} flex items-center justify-center text-white font-bold text-lg flex-shrink-0`}>
                    {persona.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-white">{persona.name}</h3>
                    <p className="text-sm text-gray-400">
                        {persona.age} years old • {persona.gender}
                    </p>
                </div>
            </div>

            {/* Basic Info Tags */}
            <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="px-2 py-0.5 text-xs bg-purple-500/20 text-purple-300 rounded-full">
                    💼 {persona.occupation}
                </span>
                <span className="px-2 py-0.5 text-xs bg-green-500/20 text-green-300 rounded-full">
                    💰 {persona.income_level}
                </span>
                <span className="px-2 py-0.5 text-xs bg-blue-500/20 text-blue-300 rounded-full">
                    🎓 {persona.education}
                </span>
                <span className="px-2 py-0.5 text-xs bg-orange-500/20 text-orange-300 rounded-full">
                    📍 {persona.location}
                </span>
            </div>

            {/* Expand Toggle */}
            <button
                onClick={() => setExpanded(!expanded)}
                className="mt-3 w-full py-2 text-sm text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 rounded-lg transition-all flex items-center justify-center gap-1"
            >
                {expanded ? (
                    <>
                        <span>▲</span> Hide Details
                    </>
                ) : (
                    <>
                        <span>▼</span> View Full Details
                    </>
                )}
            </button>

            {/* Expanded Details */}
            {expanded && (
                <div className="mt-3 pt-3 border-t border-gray-700/50 space-y-4 animate-fade-in">
                    {/* Interests */}
                    {persona.interests && (persona.interests as string[]).length > 0 && (
                        <div>
                            <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">🎯 Interests</p>
                            <div className="flex flex-wrap gap-1.5">
                                {(persona.interests as string[]).map((interest, i) => (
                                    <span key={i} className="px-2 py-1 text-xs bg-gray-700/50 text-gray-300 rounded-lg">
                                        {interest}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Pain Points */}
                    {persona.pain_points && (persona.pain_points as string[]).length > 0 && (
                        <div>
                            <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">😣 Pain Points</p>
                            <div className="flex flex-wrap gap-1.5">
                                {(persona.pain_points as string[]).map((point, i) => (
                                    <span key={i} className="px-2 py-1 text-xs bg-red-500/20 text-red-300 rounded-lg">
                                        {point}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Buying Behaviors */}
                    {persona.buying_behaviors && (persona.buying_behaviors as string[]).length > 0 && (
                        <div>
                            <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">🛒 Buying Behaviors</p>
                            <div className="flex flex-wrap gap-1.5">
                                {(persona.buying_behaviors as string[]).map((behavior, i) => (
                                    <span key={i} className="px-2 py-1 text-xs bg-green-500/20 text-green-300 rounded-lg">
                                        {behavior}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Personality Summary */}
                    <div>
                        <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">💭 Personality</p>
                        <p className="text-sm text-gray-300 leading-relaxed bg-gray-700/30 p-3 rounded-lg">
                            {persona.personality_summary}
                        </p>
                    </div>
                </div>
            )}

            {/* Preview text when collapsed */}
            {!expanded && (
                <p className="mt-3 text-sm text-gray-400 line-clamp-2">
                    {persona.personality_summary}
                </p>
            )}
        </div>
    );
}
