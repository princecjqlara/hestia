'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface Business {
    id: string;
    name: string;
    description: string;
    target_audience: string;
    location: string;
}

export default function IdeasPage() {
    const params = useParams();
    const router = useRouter();
    const businessId = params.businessId as string;

    const [business, setBusiness] = useState<Business | null>(null);
    const [loading, setLoading] = useState(true);
    const [ideas, setIdeas] = useState<string[]>([]);
    const [newIdea, setNewIdea] = useState('');
    const [bulkIdeasText, setBulkIdeasText] = useState('');
    const [saving, setSaving] = useState(false);
    const [targetPersonas, setTargetPersonas] = useState(5);
    const [creatingPersonas, setCreatingPersonas] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const [error, setError] = useState('');

    // Fetch business info
    useEffect(() => {
        async function fetchBusiness() {
            try {
                const res = await fetch(`/api/business/${businessId}`);
                const data = await res.json();
                if (res.ok) {
                    setBusiness(data);
                }
            } catch (err) {
                console.error('Failed to fetch business:', err);
            } finally {
                setLoading(false);
            }
        }
        fetchBusiness();
    }, [businessId]);

    const handleAddBulk = () => {
        const lines = bulkIdeasText.split('\n')
            .map(line => line.replace(/^[•\-\*\d\.]\s*/, '').trim())
            .filter(line => line.length > 0);
        if (lines.length > 0) {
            setIdeas(prev => [...prev, ...lines]);
            setBulkIdeasText('');
        }
    };

    const handleAddSingle = () => {
        if (newIdea.trim()) {
            setIdeas(prev => [...prev, newIdea.trim()]);
            setNewIdea('');
        }
    };

    const handleRemoveIdea = (index: number) => {
        setIdeas(prev => prev.filter((_, i) => i !== index));
    };

    const handleTestIdeas = () => {
        // Store ideas and redirect to hooks page for testing
        localStorage.setItem(`ideas_${businessId}`, JSON.stringify(ideas));
        router.push(`/hooks/${businessId}?withIdeas=true`);
    };

    const handleTestWithAds = () => {
        // Store ideas and redirect to ads page
        localStorage.setItem(`ideas_${businessId}`, JSON.stringify(ideas));
        router.push(`/ads/${businessId}?withIdeas=true`);
    };

    const handleCreatePersonas = async () => {
        if (ideas.length === 0) {
            setError('Add at least one idea before creating personas');
            return;
        }

        if (targetPersonas === 0) {
            setError('Please select the number of personas to generate');
            return;
        }

        setCreatingPersonas(true);
        setError('');
        setStatusMessage('Saving your ideas as hooks...');

        try {
            // Save ideas as hooks
            const hooksResponse = await fetch('/api/hooks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    business_id: businessId,
                    hooks: ideas,
                }),
            });

            if (!hooksResponse.ok) {
                const data = await hooksResponse.json();
                throw new Error(data.error || 'Failed to save ideas as hooks');
            }

            setStatusMessage(`Generating ${targetPersonas} AI personas...`);

            // Start scoring cycle
            const cycleResponse = await fetch('/api/cycles/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    business_id: businessId,
                    target_personas: targetPersonas,
                    selected_batch_ids: [],
                }),
            });

            const cycleData = await cycleResponse.json();

            if (!cycleResponse.ok) {
                throw new Error(cycleData.error || 'Failed to start persona generation');
            }

            // Redirect to scoring page
            router.push(`/scoring/${cycleData.cycle_id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
            setCreatingPersonas(false);
            setStatusMessage('');
        }
    };

    if (loading) {
        return (
            <div className="max-w-4xl mx-auto px-4 py-12">
                <div className="animate-pulse">
                    <div className="h-8 bg-gray-700 rounded w-1/3 mb-4"></div>
                    <div className="h-4 bg-gray-700 rounded w-2/3"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="mb-8">
                <button
                    onClick={() => router.back()}
                    className="text-gray-400 hover:text-white mb-4 flex items-center gap-1"
                >
                    ← Back
                </button>
                <h1 className="text-3xl font-bold mb-2">💡 Ad Ideas & Concepts</h1>
                <p className="text-gray-400">
                    Add your hook ideas, headlines, or ad concepts for {business?.name || 'your business'}
                </p>
            </div>

            {/* Bulk Input */}
            <section className="mb-8 bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-6">
                <h2 className="text-xl font-semibold mb-4">Add Multiple Ideas</h2>
                <p className="text-sm text-gray-400 mb-4">
                    Paste or type multiple ideas, one per line. Great for brainstorming sessions.
                </p>
                <textarea
                    value={bulkIdeasText}
                    onChange={(e) => setBulkIdeasText(e.target.value)}
                    placeholder="Enter your ideas here, one per line:
• Gusto mo bang ma-DOUBLE ang sales mo in just 30 days?
• Warning: 97% ng mga business ang FAIL dahil sa mistake na 'to
• Ang SECRET formula para kumita ng ₱100k monthly
• Stop wasting money on ads that don't convert
• The #1 reason your competitors are winning"
                    rows={6}
                    className="w-full px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none"
                />
                <button
                    onClick={handleAddBulk}
                    disabled={!bulkIdeasText.trim()}
                    className="mt-3 px-6 py-2 bg-yellow-600 hover:bg-yellow-500 text-white font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    ➕ Add All Ideas
                </button>
            </section>

            {/* Single Input */}
            <section className="mb-8 bg-gray-800/30 border border-gray-700/50 rounded-xl p-6">
                <h2 className="text-lg font-semibold mb-3">Add Single Idea</h2>
                <div className="flex gap-3">
                    <input
                        type="text"
                        value={newIdea}
                        onChange={(e) => setNewIdea(e.target.value)}
                        placeholder="Type an idea and press Enter..."
                        className="flex-1 px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                        onKeyDown={(e) => e.key === 'Enter' && handleAddSingle()}
                    />
                    <button
                        onClick={handleAddSingle}
                        disabled={!newIdea.trim()}
                        className="px-6 py-3 bg-gray-600 hover:bg-gray-500 text-white font-medium rounded-xl transition-all disabled:opacity-50"
                    >
                        ➕ Add
                    </button>
                </div>
            </section>

            {/* Ideas List */}
            {ideas.length > 0 && (
                <section className="mb-8 bg-gray-800/30 border border-gray-700/50 rounded-xl p-6">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-semibold">Your Ideas ({ideas.length})</h2>
                        <button
                            onClick={() => setIdeas([])}
                            className="text-sm text-red-400 hover:text-red-300"
                        >
                            Clear All
                        </button>
                    </div>
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                        {ideas.map((idea, index) => (
                            <div
                                key={index}
                                className="flex items-center gap-3 px-4 py-3 bg-gray-900/50 rounded-lg group"
                            >
                                <span className="text-yellow-400 font-medium">{index + 1}.</span>
                                <span className="flex-1 text-gray-200">{idea}</span>
                                <button
                                    onClick={() => handleRemoveIdea(index)}
                                    className="text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity px-2"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Action Buttons */}
            {ideas.length > 0 && (
                <>
                    {/* Error Display */}
                    {error && (
                        <div className="mb-6 bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-xl">
                            {error}
                        </div>
                    )}

                    {/* Create Personas Section - Primary Action */}
                    <section className="mb-6 bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/30 rounded-xl p-6">
                        <h2 className="text-xl font-semibold mb-2">🧠 Create Personas & Score</h2>
                        <p className="text-gray-400 mb-4">
                            Generate AI personas to score your {ideas.length} ideas directly.
                        </p>

                        {/* Persona Slider */}
                        <div className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/50 mb-4">
                            <label htmlFor="personas" className="block text-sm font-medium text-gray-300 mb-3">
                                Number of Personas to Generate
                            </label>
                            <div className="flex items-center gap-4">
                                <input
                                    type="range"
                                    id="personas"
                                    min="5"
                                    max="100"
                                    step="5"
                                    value={targetPersonas}
                                    onChange={(e) => setTargetPersonas(Number(e.target.value))}
                                    className="flex-1 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
                                />
                                <span className="text-xl font-bold text-green-400 min-w-[60px] text-right">
                                    {targetPersonas}
                                </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-2">
                                More personas = more diverse feedback, but takes longer
                            </p>
                        </div>

                        <button
                            onClick={handleCreatePersonas}
                            disabled={creatingPersonas}
                            className="w-full py-4 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-semibold rounded-xl transition-all shadow-lg shadow-green-500/25 hover:shadow-green-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {creatingPersonas ? (
                                <span className="flex items-center justify-center gap-2">
                                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    {statusMessage || 'Creating personas...'}
                                </span>
                            ) : (
                                `🚀 Create ${targetPersonas} Personas & Score Ideas`
                            )}
                        </button>
                    </section>

                    {/* Alternative Options */}
                    <section className="bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-500/30 rounded-xl p-6">
                        <h2 className="text-lg font-semibold mb-3 text-gray-400">Alternative Options</h2>
                        <p className="text-gray-500 text-sm mb-4">
                            Or continue to other pages with your ideas:
                        </p>
                        <div className="flex flex-col sm:flex-row gap-4">
                            <button
                                onClick={handleTestIdeas}
                                className="flex-1 py-3 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded-xl transition-all"
                            >
                                🔥 Test as Hooks
                            </button>
                            <button
                                onClick={handleTestWithAds}
                                className="flex-1 py-3 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded-xl transition-all"
                            >
                                📷 Use with Static Ads
                            </button>
                        </div>
                    </section>
                </>
            )}

            {/* Empty State */}
            {ideas.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                    <div className="text-6xl mb-4">💡</div>
                    <p className="text-lg mb-2">No ideas yet</p>
                    <p>Start adding your ad ideas above to test them with AI personas</p>
                </div>
            )}
        </div>
    );
}
