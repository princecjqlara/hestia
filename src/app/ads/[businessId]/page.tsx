'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AdUploader from '@/components/AdUploader';

interface StaticAd {
    id: string;
    image_url: string;
    image_name: string;
    description?: string;
}

interface PersonaBatch {
    id: string;
    business_id: string;
    business_name: string;
    business_description: string;
    persona_count: number;
    created_at: string;
    match_score?: number;
    matched_terms?: string[];
    sample_occupations?: string[];
    sample_interests?: string[];
    age_range?: string;
}

export default function AdTestingPage() {
    const params = useParams();
    const router = useRouter();
    const businessId = params.businessId as string;

    const [ads, setAds] = useState<StaticAd[]>([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState('');
    const [cycleId, setCycleId] = useState('');
    const [personaCount, setPersonaCount] = useState(50);
    const [generatedPersonas, setGeneratedPersonas] = useState(0);
    const [reusedPersonas, setReusedPersonas] = useState(0);
    const [searchKeywords, setSearchKeywords] = useState('');
    const [searchResults, setSearchResults] = useState<PersonaBatch[]>([]);
    const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [result, setResult] = useState<any>(null);

    // Ad Ideas state
    const [adIdeas, setAdIdeas] = useState<string[]>([]);
    const [newIdea, setNewIdea] = useState('');
    const [bulkIdeasText, setBulkIdeasText] = useState('');

    // Fetch existing ads
    useEffect(() => {
        async function fetchAds() {
            try {
                const res = await fetch(`/api/ads?business_id=${businessId}`);
                const data = await res.json();
                if (res.ok) {
                    setAds(data.ads || []);
                }
            } catch (err) {
                console.error('Failed to fetch ads:', err);
            } finally {
                setLoading(false);
            }
        }
        fetchAds();
    }, [businessId]);

    const handleUploadComplete = (ad: StaticAd) => {
        setAds(prev => [...prev, ad]);
    };

    const handleSearchBatches = async () => {
        if (!searchKeywords.trim()) {
            setError('Please enter search keywords');
            return;
        }

        setSearching(true);
        setError('');
        setSearchResults([]);

        try {
            const keywords = searchKeywords.split(',').map(k => k.trim()).filter(k => k.length > 0);

            const response = await fetch('/api/ads/search-batches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ keywords }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Search failed');
            }

            setSearchResults(data.batches || []);
            if (data.batches?.length === 0) {
                setError('No matching batches found. Try different keywords or click "Show All".');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Search failed');
        } finally {
            setSearching(false);
        }
    };

    const handleShowAllBatches = async () => {
        setSearching(true);
        setError('');
        setSearchResults([]);

        try {
            const response = await fetch('/api/ads/all-batches');
            const data = await response.json();

            setSearchResults(data.batches || []);
            if (data.batches?.length === 0) {
                setError('No persona batches exist yet. Run a hook test first to create personas.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load batches');
        } finally {
            setSearching(false);
        }
    };

    const toggleBatchSelection = (batchId: string) => {
        setSelectedBatches(prev =>
            prev.includes(batchId)
                ? prev.filter(id => id !== batchId)
                : [...prev, batchId]
        );
    };

    const handleGeneratePersonas = async () => {
        setGenerating(true);
        setError('');

        console.log('[DEBUG] Generating personas with:', {
            business_id: businessId,
            count: personaCount,
            selected_batch_ids: selectedBatches,
        });

        try {
            const response = await fetch('/api/ads/generate-personas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    business_id: businessId,
                    count: personaCount,
                    selected_batch_ids: selectedBatches,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to generate personas');
            }

            setCycleId(data.cycle_id);
            setGeneratedPersonas(data.persona_count);
            setReusedPersonas(data.reused_count || 0);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Generation failed');
        } finally {
            setGenerating(false);
        }
    };

    const handleStartScoring = async () => {
        if (!cycleId) {
            setError('Please generate personas first');
            return;
        }

        setProcessing(true);
        setError('');
        setResult(null);

        try {
            const response = await fetch('/api/ads/process', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cycle_id: cycleId,
                    business_id: businessId,
                    ad_ideas: adIdeas, // Pass ideas for context
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Scoring failed');
            }

            setResult(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Scoring failed');
        } finally {
            setProcessing(false);
        }
    };

    const handleDeleteAd = async (adId: string) => {
        setAds(prev => prev.filter(a => a.id !== adId));
    };

    const selectedPersonaCount = searchResults
        .filter(b => selectedBatches.includes(b.id))
        .reduce((sum, b) => sum + b.persona_count, 0);

    return (
        <div className="max-w-5xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="mb-8">
                <button
                    onClick={() => router.back()}
                    className="text-gray-400 hover:text-white mb-4 flex items-center gap-1"
                >
                    ← Back
                </button>
                <h1 className="text-3xl font-bold mb-2">📷 Static Ad Testing</h1>
                <p className="text-gray-400">
                    Upload ad images and test with AI personas using Kimi K2.5 vision
                </p>
            </div>

            {/* Upload Section */}
            <section className="mb-8">
                <h2 className="text-xl font-semibold mb-4">Step 1: Upload Ad Images</h2>
                <AdUploader
                    businessId={businessId}
                    onUploadComplete={handleUploadComplete}
                />
            </section>

            {/* Uploaded Ads Grid */}
            {ads.length > 0 && (
                <section className="mb-8">
                    <h2 className="text-xl font-semibold mb-4">
                        Uploaded Ads ({ads.length})
                    </h2>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {ads.map((ad) => (
                            <div
                                key={ad.id}
                                className="relative group bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden"
                            >
                                <img
                                    src={ad.image_url}
                                    alt={ad.image_name}
                                    className="w-full h-40 object-cover"
                                />
                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <button
                                        onClick={() => handleDeleteAd(ad.id)}
                                        className="px-3 py-1.5 bg-red-500/80 text-white text-sm rounded-lg"
                                    >
                                        🗑️ Remove
                                    </button>
                                </div>
                                <div className="p-3">
                                    <p className="text-sm text-gray-300 truncate">
                                        {ad.image_name}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Ad Ideas Input Section */}
            {ads.length > 0 && (
                <section className="mb-8 bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-2">💡 Ad Ideas & Concepts (Optional)</h2>
                    <p className="text-sm text-gray-400 mb-4">
                        Add hooks, headlines, or concepts for your ads. These will be used as context during scoring.
                    </p>

                    {/* Bulk Input */}
                    <div className="mb-4">
                        <textarea
                            value={bulkIdeasText}
                            onChange={(e) => setBulkIdeasText(e.target.value)}
                            placeholder="Enter multiple ideas, one per line:
• Gusto mo bang ma-DOUBLE ang sales mo?
• Warning: 97% ng businesses FAIL dahil sa mistake na 'to
• Ang SECRET formula para kumita ng ₱100k monthly"
                            rows={4}
                            className="w-full px-4 py-3 bg-gray-700/50 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none"
                        />
                        <button
                            onClick={() => {
                                const lines = bulkIdeasText.split('\n')
                                    .map(line => line.replace(/^[•\-\*]\s*/, '').trim())
                                    .filter(line => line.length > 0);
                                if (lines.length > 0) {
                                    setAdIdeas(prev => [...prev, ...lines]);
                                    setBulkIdeasText('');
                                }
                            }}
                            disabled={!bulkIdeasText.trim()}
                            className="mt-2 px-4 py-2 bg-yellow-600 hover:bg-yellow-500 text-white font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            ➕ Add All Ideas
                        </button>
                    </div>

                    {/* Individual Input */}
                    <div className="flex gap-2 mb-4">
                        <input
                            type="text"
                            value={newIdea}
                            onChange={(e) => setNewIdea(e.target.value)}
                            placeholder="Add single idea..."
                            className="flex-1 px-4 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && newIdea.trim()) {
                                    setAdIdeas(prev => [...prev, newIdea.trim()]);
                                    setNewIdea('');
                                }
                            }}
                        />
                        <button
                            onClick={() => {
                                if (newIdea.trim()) {
                                    setAdIdeas(prev => [...prev, newIdea.trim()]);
                                    setNewIdea('');
                                }
                            }}
                            disabled={!newIdea.trim()}
                            className="px-4 py-2 bg-gray-600 hover:bg-gray-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                        >
                            ➕ Add
                        </button>
                    </div>

                    {/* Ideas List */}
                    {adIdeas.length > 0 && (
                        <div className="space-y-2">
                            <div className="flex justify-between items-center">
                                <h3 className="text-sm font-medium text-gray-300">
                                    Your Ideas ({adIdeas.length})
                                </h3>
                                <button
                                    onClick={() => setAdIdeas([])}
                                    className="text-xs text-red-400 hover:text-red-300"
                                >
                                    Clear All
                                </button>
                            </div>
                            <div className="max-h-48 overflow-y-auto space-y-1">
                                {adIdeas.map((idea, index) => (
                                    <div
                                        key={index}
                                        className="flex items-center gap-2 px-3 py-2 bg-gray-800/50 rounded-lg group"
                                    >
                                        <span className="text-yellow-400 text-sm">{index + 1}.</span>
                                        <span className="flex-1 text-sm text-gray-200 truncate">{idea}</span>
                                        <button
                                            onClick={() => setAdIdeas(prev => prev.filter((_, i) => i !== index))}
                                            className="text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* Persona Generation Section */}
            {ads.length > 0 && !cycleId && (
                <section className="mb-8 bg-purple-500/10 border border-purple-500/30 rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-4">Step 2: Build Your Persona Pool</h2>

                    {/* Search Existing Batches */}
                    <div className="mb-6">
                        <h3 className="text-lg font-medium mb-3">🔍 Search Existing Persona Batches</h3>
                        <p className="text-sm text-gray-400 mb-3">
                            Search by business, demographics, interests, occupation, income level, etc.
                        </p>
                        <div className="flex gap-3 relative">
                            <div className="flex-1 relative">
                                <input
                                    type="text"
                                    value={searchKeywords}
                                    onChange={async (e) => {
                                        const value = e.target.value;
                                        setSearchKeywords(value);
                                        if (value.length >= 2) {
                                            try {
                                                const res = await fetch(`/api/ads/suggestions?q=${encodeURIComponent(value)}`);
                                                const data = await res.json();
                                                setSuggestions(data.suggestions || []);
                                                setShowSuggestions(true);
                                            } catch (e) {
                                                setSuggestions([]);
                                            }
                                        } else {
                                            setSuggestions([]);
                                            setShowSuggestions(false);
                                        }
                                    }}
                                    onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                                    onBlur={() => { }}
                                    placeholder="e.g., fitness, entrepreneur, high income, marketing"
                                    className="w-full px-4 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    onKeyDown={(e) => e.key === 'Enter' && handleSearchBatches()}
                                />
                                {/* Autocomplete Dropdown */}
                                {showSuggestions && suggestions.length > 0 && (
                                    <div className="absolute z-50 w-full mt-1 bg-gray-800 border border-gray-600 rounded-lg shadow-xl overflow-hidden">
                                        {suggestions.map((suggestion, idx) => (
                                            <div
                                                key={idx}
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    const current = searchKeywords.split(',').map(k => k.trim()).filter(k => k);
                                                    if (!current.includes(suggestion)) {
                                                        current.push(suggestion);
                                                    }
                                                    setSearchKeywords(current.join(', '));
                                                    setShowSuggestions(false);
                                                }}
                                                className="w-full px-4 py-2 text-left text-sm hover:bg-purple-500/30 text-gray-200 flex items-center gap-2 cursor-pointer"
                                            >
                                                <span className="text-purple-400">+</span>
                                                {suggestion}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={handleSearchBatches}
                                disabled={searching}
                                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                            >
                                {searching ? 'Loading...' : '🔍 Search'}
                            </button>
                            <button
                                onClick={handleShowAllBatches}
                                disabled={searching}
                                className="px-4 py-2 bg-gray-600 hover:bg-gray-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                            >
                                📋 Show All
                            </button>
                        </div>
                    </div>

                    {/* Search Results */}
                    {searchResults.length > 0 && (
                        <div className="mb-6 bg-gray-800/50 rounded-lg p-4">
                            <h4 className="text-sm font-medium text-gray-300 mb-3">
                                Found {searchResults.length} batches - Select to include:
                            </h4>
                            <div className="space-y-2 max-h-60 overflow-y-auto">
                                {searchResults.map((batch) => (
                                    <label
                                        key={batch.id}
                                        className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${selectedBatches.includes(batch.id)
                                            ? 'bg-purple-500/30 border border-purple-500/50'
                                            : 'bg-gray-700/30 hover:bg-gray-700/50 border border-transparent'
                                            }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedBatches.includes(batch.id)}
                                            onChange={() => toggleBatchSelection(batch.id)}
                                            className="w-4 h-4 accent-purple-500"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-white">{batch.business_name}</p>
                                            <p className="text-xs text-gray-400 truncate">{batch.business_description}</p>
                                            {/* Demographics preview */}
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {batch.sample_occupations?.slice(0, 2).map((occ, i) => (
                                                    <span key={i} className="px-1.5 py-0.5 bg-blue-500/20 text-blue-300 text-xs rounded">
                                                        {occ}
                                                    </span>
                                                ))}
                                                {batch.age_range && (
                                                    <span className="px-1.5 py-0.5 bg-green-500/20 text-green-300 text-xs rounded">
                                                        Age {batch.age_range}
                                                    </span>
                                                )}
                                                {batch.sample_interests?.slice(0, 2).map((int, i) => (
                                                    <span key={i} className="px-1.5 py-0.5 bg-orange-500/20 text-orange-300 text-xs rounded">
                                                        {int}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                        <span className="px-2 py-1 bg-purple-500/20 text-purple-300 text-sm rounded whitespace-nowrap">
                                            {batch.persona_count} personas
                                        </span>
                                    </label>
                                ))}
                            </div>
                            {selectedBatches.length > 0 && (
                                <div className="mt-3 pt-3 border-t border-gray-700 text-sm text-purple-300">
                                    ✅ Selected: {selectedBatches.length} batches ({selectedPersonaCount} personas)
                                </div>
                            )}
                        </div>
                    )}

                    {/* Generate New Personas */}
                    <div className="pt-4 border-t border-gray-700/50">
                        <h3 className="text-lg font-medium mb-3">👥 Generate New Personas</h3>
                        <div className="flex items-end gap-4">
                            <div>
                                <label className="block text-sm text-gray-400 mb-2">
                                    New Personas to Generate
                                </label>
                                <select
                                    value={personaCount}
                                    onChange={(e) => setPersonaCount(Number(e.target.value))}
                                    className="px-4 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    disabled={generating}
                                >
                                    <option value={0}>0 (use selected only)</option>
                                    <option value={25}>25 new personas</option>
                                    <option value={50}>50 new personas</option>
                                    <option value={100}>100 new personas</option>
                                </select>
                            </div>
                            <button
                                onClick={handleGeneratePersonas}
                                disabled={generating || (personaCount === 0 && selectedBatches.length === 0)}
                                className="px-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                            >
                                {generating ? (
                                    <span className="flex items-center gap-2">
                                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                        </svg>
                                        Building Pool...
                                    </span>
                                ) : (
                                    `🚀 Create Pool (${personaCount + selectedPersonaCount} personas)`
                                )}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="mt-4 bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg text-sm">
                            {error}
                        </div>
                    )}
                </section>
            )}

            {/* Personas Ready */}
            {cycleId && (
                <section className="mb-8 bg-green-500/10 border border-green-500/30 rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-2">✅ Persona Pool Ready</h2>
                    <p className="text-gray-400 mb-4">
                        {generatedPersonas} personas ready to score your ads
                        {reusedPersonas > 0 && ` (${reusedPersonas} from search, ${generatedPersonas - reusedPersonas} new)`}
                    </p>
                </section>
            )}

            {/* Scoring Section */}
            {ads.length > 0 && cycleId && (
                <section className="mb-8 bg-blue-500/10 border border-blue-500/30 rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-4">Step 3: Score Ads with Kimi K2.5 Vision</h2>
                    <p className="text-gray-400 mb-4">
                        Each persona will analyze your ad images and provide visual feedback and scores.
                    </p>

                    <button
                        onClick={handleStartScoring}
                        disabled={processing || ads.length === 0}
                        className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                    >
                        {processing ? (
                            <span className="flex items-center gap-2">
                                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                Scoring with Vision AI...
                            </span>
                        ) : (
                            '🎯 Start Ad Scoring'
                        )}
                    </button>

                    {result && (
                        <div className="mt-4 bg-green-500/10 border border-green-500/50 text-green-400 px-4 py-4 rounded-lg">
                            <p className="font-medium mb-2">✅ Scoring Complete!</p>
                            <div className="grid grid-cols-3 gap-4 text-center">
                                <div>
                                    <p className="text-2xl font-bold">{result.ads_scored}</p>
                                    <p className="text-sm text-gray-400">Ads Scored</p>
                                </div>
                                <div>
                                    <p className="text-2xl font-bold">{result.personas_used}</p>
                                    <p className="text-sm text-gray-400">Personas Used</p>
                                </div>
                                <div>
                                    <p className="text-2xl font-bold">{result.total_votes}</p>
                                    <p className="text-sm text-gray-400">Total Votes</p>
                                </div>
                            </div>
                            <button
                                onClick={() => router.push(`/ads/results/${cycleId}?business=${businessId}`)}
                                className="mt-4 w-full py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg transition-colors"
                            >
                                View Ad Results →
                            </button>
                        </div>
                    )}
                </section>
            )}

            {/* Empty State */}
            {!loading && ads.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                    <p className="text-lg mb-2">No ads uploaded yet</p>
                    <p>Upload some ad images to get started</p>
                </div>
            )}
        </div>
    );
}
