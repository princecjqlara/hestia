'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface BatchResult {
    cycle_id: string;
    cycle_date: string;
    persona_count: number;
    business_name: string;
}

interface HookEditorProps {
    businessId: string;
}

export default function HookEditor({ businessId }: HookEditorProps) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hooks, setHooks] = useState<string[]>(['']);
    const [targetPersonas, setTargetPersonas] = useState(5);
    const [statusMessage, setStatusMessage] = useState('');

    // Batch selection state
    const [searchKeyword, setSearchKeyword] = useState('');
    const [searchResults, setSearchResults] = useState<BatchResult[]>([]);
    const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
    const [selectedPersonaCount, setSelectedPersonaCount] = useState(0);
    const [searching, setSearching] = useState(false);

    const addHook = () => {
        setHooks(prev => [...prev, '']);
    };

    const removeHook = (index: number) => {
        if (hooks.length > 1) {
            setHooks(prev => prev.filter((_, i) => i !== index));
        }
    };

    const updateHook = (index: number, value: string) => {
        setHooks(prev => prev.map((h, i) => i === index ? value : h));
    };

    // Search for existing batches
    const handleSearchBatches = async () => {
        if (!searchKeyword.trim()) {
            setError('Enter a keyword to search for existing persona batches');
            return;
        }

        setSearching(true);
        setError('');

        try {
            const response = await fetch(`/api/ads/search-batches?keyword=${encodeURIComponent(searchKeyword)}&businessId=${businessId}`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Search failed');
            }

            setSearchResults(data.batches || []);
            if (data.batches?.length === 0) {
                setError('No matching batches found. Try different keywords.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Search failed');
        } finally {
            setSearching(false);
        }
    };

    // Show all batches
    const handleShowAllBatches = async () => {
        setSearching(true);
        setError('');

        try {
            const response = await fetch(`/api/ads/all-batches?businessId=${businessId}`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to load batches');
            }

            setSearchResults(data.batches || []);
            if (data.batches?.length === 0) {
                setError('No existing batches found. All personas will be newly generated.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load batches');
        } finally {
            setSearching(false);
        }
    };

    // Toggle batch selection
    const toggleBatch = (cycleId: string, personaCount: number) => {
        setSelectedBatches(prev => {
            if (prev.includes(cycleId)) {
                setSelectedPersonaCount(count => count - personaCount);
                return prev.filter(id => id !== cycleId);
            } else {
                setSelectedPersonaCount(count => count + personaCount);
                return [...prev, cycleId];
            }
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const validHooks = hooks.filter(h => h.trim().length > 0);
        if (validHooks.length === 0) {
            setError('Add at least one hook');
            return;
        }

        if (targetPersonas === 0 && selectedBatches.length === 0) {
            setError('Either generate new personas or select existing batches');
            return;
        }

        setLoading(true);
        setError('');
        setStatusMessage('Saving hooks...');

        try {
            // Save hooks
            const hooksResponse = await fetch('/api/hooks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    business_id: businessId,
                    hooks: validHooks,
                }),
            });

            if (!hooksResponse.ok) {
                const data = await hooksResponse.json();
                throw new Error(data.error || 'Failed to save hooks');
            }

            const totalPersonas = targetPersonas + selectedPersonaCount;
            setStatusMessage(`Processing with ${totalPersonas} personas (${selectedPersonaCount} reused + ${targetPersonas} new)...`);

            // Start scoring cycle with batch selection
            const cycleResponse = await fetch('/api/cycles/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    business_id: businessId,
                    target_personas: targetPersonas,
                    selected_batch_ids: selectedBatches,
                }),
            });

            const cycleData = await cycleResponse.json();

            if (!cycleResponse.ok) {
                throw new Error(cycleData.error || 'Failed to start scoring');
            }

            router.push(`/scoring/${cycleData.cycle_id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
                <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-xl">
                    {error}
                </div>
            )}

            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-gray-300">
                        Your Marketing Hooks
                    </label>
                    <span className="text-sm text-gray-500">{hooks.length} hook(s)</span>
                </div>

                {hooks.map((hook, index) => (
                    <div key={index} className="relative group">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-purple-400 font-medium">Hook #{index + 1}</span>
                        </div>
                        <div className="flex gap-2">
                            <textarea
                                value={hook}
                                onChange={(e) => updateHook(index, e.target.value)}
                                rows={3}
                                className="flex-1 px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all resize-none"
                                placeholder="Enter your marketing hook, tagline, or ad copy..."
                            />
                            {hooks.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => removeHook(index)}
                                    className="px-3 py-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all self-start"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            )}
                        </div>
                    </div>
                ))}

                <button
                    type="button"
                    onClick={addHook}
                    className="w-full py-3 border-2 border-dashed border-gray-700 hover:border-purple-500/50 rounded-xl text-gray-400 hover:text-purple-400 transition-all flex items-center justify-center gap-2"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Add Another Hook
                </button>
            </div>

            {/* Batch Selection Section */}
            <div className="bg-gradient-to-br from-purple-900/20 to-pink-900/20 rounded-xl p-4 border border-purple-500/30">
                <h3 className="text-sm font-medium text-purple-300 mb-3 flex items-center gap-2">
                    🔄 Reuse Existing Personas (Optional)
                </h3>
                <p className="text-xs text-gray-400 mb-3">
                    Search for existing persona batches to reuse. This saves time and ensures consistency.
                </p>

                <div className="flex gap-2 mb-3">
                    <input
                        type="text"
                        value={searchKeyword}
                        onChange={(e) => setSearchKeyword(e.target.value)}
                        placeholder="Search by business name..."
                        className="flex-1 px-3 py-2 bg-gray-800/50 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearchBatches())}
                    />
                    <button
                        type="button"
                        onClick={handleSearchBatches}
                        disabled={searching}
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                    >
                        {searching ? '...' : '🔍'}
                    </button>
                    <button
                        type="button"
                        onClick={handleShowAllBatches}
                        disabled={searching}
                        className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                    >
                        📋 All
                    </button>
                </div>

                {/* Search Results */}
                {searchResults.length > 0 && (
                    <div className="max-h-40 overflow-y-auto space-y-2">
                        {searchResults.map((batch) => (
                            <label
                                key={batch.cycle_id}
                                className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${selectedBatches.includes(batch.cycle_id)
                                        ? 'bg-purple-500/30 border border-purple-500'
                                        : 'bg-gray-800/50 border border-gray-700 hover:border-purple-500/50'
                                    }`}
                            >
                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={selectedBatches.includes(batch.cycle_id)}
                                        onChange={() => toggleBatch(batch.cycle_id, batch.persona_count)}
                                        className="rounded border-gray-600 text-purple-500 focus:ring-purple-500"
                                    />
                                    <div>
                                        <span className="text-sm text-white">{batch.business_name}</span>
                                        <span className="text-xs text-gray-400 ml-2">
                                            {new Date(batch.cycle_date).toLocaleDateString()}
                                        </span>
                                    </div>
                                </div>
                                <span className="text-xs text-purple-400 font-medium">
                                    {batch.persona_count} personas
                                </span>
                            </label>
                        ))}
                    </div>
                )}

                {selectedBatches.length > 0 && (
                    <div className="mt-3 p-2 bg-green-500/10 border border-green-500/30 rounded-lg">
                        <p className="text-sm text-green-400">
                            ✓ {selectedBatches.length} batch(es) selected ({selectedPersonaCount} personas)
                        </p>
                    </div>
                )}
            </div>

            {/* New Personas Slider */}
            <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50">
                <label htmlFor="personas" className="block text-sm font-medium text-gray-300 mb-3">
                    New Personas to Generate
                </label>
                <div className="flex items-center gap-4">
                    <input
                        type="range"
                        id="personas"
                        min="0"
                        max="100"
                        step="5"
                        value={targetPersonas}
                        onChange={(e) => setTargetPersonas(Number(e.target.value))}
                        className="flex-1 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                    />
                    <span className="text-xl font-bold text-purple-400 min-w-[60px] text-right">
                        {targetPersonas}
                    </span>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                    {selectedPersonaCount > 0
                        ? `Total: ${selectedPersonaCount + targetPersonas} personas (${selectedPersonaCount} reused + ${targetPersonas} new)`
                        : 'Set to 0 if only reusing existing personas'
                    }
                </p>
            </div>

            <button
                type="submit"
                disabled={loading || (targetPersonas === 0 && selectedBatches.length === 0)}
                className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40"
            >
                {loading ? (
                    <span className="flex flex-col items-center justify-center gap-2">
                        <span className="flex items-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            {statusMessage || 'Processing...'}
                        </span>
                    </span>
                ) : (
                    `🚀 Start Scoring (${selectedPersonaCount + targetPersonas} Personas)`
                )}
            </button>
        </form>
    );
}
