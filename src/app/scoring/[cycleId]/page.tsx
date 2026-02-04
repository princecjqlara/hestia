'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import PersonaCard from '@/components/PersonaCard';
import { Persona } from '@/types';

interface CycleStatus {
    id: string;
    status: string;
    target_personas: number;
    completed_personas: number;
    persona_count: number;
    vote_count: number;
}

export default function ScoringPage({
    params,
}: {
    params: Promise<{ cycleId: string }>;
}) {
    const router = useRouter();
    const [cycleId, setCycleId] = useState<string>('');
    const [status, setStatus] = useState<CycleStatus | null>(null);
    const [personas, setPersonas] = useState<Persona[]>([]);
    const [error, setError] = useState('');

    useEffect(() => {
        params.then(p => setCycleId(p.cycleId));
    }, [params]);

    const fetchData = useCallback(async () => {
        if (!cycleId) return;

        try {
            // Fetch cycle status
            const statusResponse = await fetch(`/api/cycles/${cycleId}`);
            const statusData = await statusResponse.json();

            if (!statusResponse.ok) {
                throw new Error(statusData.error || 'Failed to fetch status');
            }

            setStatus(statusData);

            // Fetch personas
            const personasResponse = await fetch(`/api/personas/${cycleId}`);
            if (personasResponse.ok) {
                const personasData = await personasResponse.json();
                setPersonas(personasData || []);
            }

            if (statusData.status === 'completed') {
                // Wait a moment then redirect to results
                setTimeout(() => {
                    router.push(`/results/${cycleId}`);
                }, 2000);
            } else if (statusData.status === 'failed') {
                setError('Scoring failed. Please try again.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
        }
    }, [cycleId, router]);

    useEffect(() => {
        if (!cycleId) return;

        fetchData();
        const interval = setInterval(fetchData, 2000);

        return () => clearInterval(interval);
    }, [cycleId, fetchData]);

    const getProgress = () => {
        if (!status) return 0;
        return Math.round((status.completed_personas / status.target_personas) * 100);
    };

    const getStatusMessage = () => {
        if (!status) return 'Connecting...';
        switch (status.status) {
            case 'generating':
                return `Generating personas (${status.completed_personas}/${status.target_personas})`;
            case 'scoring':
                return `Personas scoring hooks (${status.vote_count} votes so far)`;
            case 'completed':
                return '✓ Complete! Redirecting to results...';
            case 'failed':
                return 'Scoring failed';
            default:
                return 'Processing...';
        }
    };

    const getStatusEmoji = () => {
        if (!status) return '⏳';
        switch (status.status) {
            case 'generating':
                return '🧠';
            case 'scoring':
                return '📊';
            case 'completed':
                return '✅';
            case 'failed':
                return '❌';
            default:
                return '⏳';
        }
    };

    return (
        <div className="max-w-6xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="text-center mb-8">
                {error ? (
                    <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-6 py-4 rounded-xl mb-6">
                        {error}
                    </div>
                ) : (
                    <>
                        <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center pulse-glow">
                            <div className="text-4xl">{getStatusEmoji()}</div>
                        </div>

                        <h1 className="text-2xl font-bold mb-2">{getStatusMessage()}</h1>

                        <div className="w-full max-w-md mx-auto bg-gray-800 rounded-full h-3 mb-4 overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                                style={{ width: `${getProgress()}%` }}
                            />
                        </div>

                        <div className="flex justify-center gap-6 text-sm text-gray-400">
                            <span>👥 {personas.length} personas</span>
                            <span>🗳️ {status?.vote_count || 0} votes</span>
                        </div>
                    </>
                )}
            </div>

            {/* Live Personas Grid */}
            {personas.length > 0 && (
                <div>
                    <h2 className="text-lg font-semibold mb-4 text-gray-300">
                        Generated Personas <span className="text-purple-400">({personas.length})</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {personas.map((persona, index) => (
                            <div
                                key={persona.id}
                                className="animate-fade-in"
                                style={{ animationDelay: `${index * 100}ms` }}
                            >
                                <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 hover:border-purple-500/50 transition-all">
                                    {/* Header */}
                                    <div className="flex items-start gap-3 mb-3">
                                        <div className={`w-12 h-12 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold text-lg flex-shrink-0`}>
                                            {persona.name.charAt(0)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-semibold text-white truncate">{persona.name}</h3>
                                            <p className="text-sm text-gray-400">
                                                {persona.age} years old • {persona.gender}
                                            </p>
                                        </div>
                                        <span className="text-xs text-purple-400 font-medium">#{index + 1}</span>
                                    </div>

                                    {/* Demographics */}
                                    <div className="space-y-2 text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="text-gray-500">💼</span>
                                            <span className="text-gray-300">{persona.occupation}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-gray-500">💰</span>
                                            <span className="text-gray-300">{persona.income_level} income</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-gray-500">🎓</span>
                                            <span className="text-gray-300">{persona.education}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-gray-500">📍</span>
                                            <span className="text-gray-300">{persona.location}</span>
                                        </div>
                                    </div>

                                    {/* Interests */}
                                    {persona.interests && persona.interests.length > 0 && (
                                        <div className="mt-3">
                                            <p className="text-xs text-gray-500 mb-1">Interests</p>
                                            <div className="flex flex-wrap gap-1">
                                                {(persona.interests as string[]).slice(0, 4).map((interest, i) => (
                                                    <span key={i} className="px-2 py-0.5 text-xs bg-purple-500/20 text-purple-300 rounded-full">
                                                        {interest}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Pain Points */}
                                    {persona.pain_points && (persona.pain_points as string[]).length > 0 && (
                                        <div className="mt-2">
                                            <p className="text-xs text-gray-500 mb-1">Pain Points</p>
                                            <div className="flex flex-wrap gap-1">
                                                {(persona.pain_points as string[]).slice(0, 2).map((point, i) => (
                                                    <span key={i} className="px-2 py-0.5 text-xs bg-red-500/20 text-red-300 rounded-full">
                                                        {point}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Personality */}
                                    <p className="mt-3 text-xs text-gray-400 line-clamp-2">
                                        {persona.personality_summary}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Empty state */}
            {personas.length === 0 && !error && (
                <div className="text-center text-gray-500 py-12">
                    <div className="text-4xl mb-4">🧠</div>
                    <p>Waiting for personas to be generated...</p>
                    <p className="text-sm mt-2">This may take a moment</p>
                </div>
            )}
        </div>
    );
}
