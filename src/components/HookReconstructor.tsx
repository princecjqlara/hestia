'use client';

import React, { useState, useRef, useCallback } from 'react';

interface SourcePersona {
    id: string;
    name: string;
    suggestion: string;
    reasoning: string;
    score?: number;
    occupation?: string;
}

interface ReconstructedHook {
    hook_text: string;
    improvements: string;
    source_personas: SourcePersona[];
}

interface RescoreResult {
    hook_text: string;
    average_score: number;
    average_dimensions: {
        uniqueness: number;
        clarity: number;
        emotional_impact: number;
        relevance: number;
        memorability: number;
        action_motivation: number;
    } | null;
    total_scores: number;
    scores: {
        persona_id: string;
        persona_name: string;
        occupation: string;
        score: number;
        reasoning: string;
        dimensions?: any;
    }[];
}

interface HookReconstructorProps {
    hookId: string;
    originalHook: string;
    cycleId: string;
}

export default function HookReconstructor({ hookId, originalHook, cycleId }: HookReconstructorProps) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [count, setCount] = useState(3);
    const [reconstructedHooks, setReconstructedHooks] = useState<ReconstructedHook[]>([]);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [rescoring, setRescoring] = useState<number | null>(null);
    const [rescoreResults, setRescoreResults] = useState<{ [key: number]: RescoreResult }>({});
    const [rescoringAll, setRescoringAll] = useState(false);

    // Base hook for iterative improvement
    const [baseHook, setBaseHook] = useState(originalHook);
    const [iterationHistory, setIterationHistory] = useState<string[]>([originalHook]);

    // Editable hook state
    const [editedHook, setEditedHook] = useState(originalHook);
    const [isEditing, setIsEditing] = useState(false);
    const [originalRescoreResult, setOriginalRescoreResult] = useState<RescoreResult | null>(null);
    const [rescoringOriginal, setRescoringOriginal] = useState(false);

    // Web research is always enabled (automatic)
    const enableWebResearch = true;
    const [webResearchStats, setWebResearchStats] = useState<{
        sources_searched: number;
        competitor_hooks_found: number;
        insights_found: number;
        examples_found: number;
    } | null>(null);

    // Automation settings - keep generating until target score is reached
    const [autoMode, setAutoMode] = useState(false);
    const [targetScore, setTargetScore] = useState(7.5);
    const [autoIterationCount, setAutoIterationCount] = useState(0);
    const [maxIterations, setMaxIterations] = useState(0); // 0 = unlimited
    const [autoStatus, setAutoStatus] = useState('');
    const [bestHookFound, setBestHookFound] = useState<{ hook: string; score: number } | null>(null);
    const autoModeRef = React.useRef(false);
    const [autoProcessLog, setAutoProcessLog] = useState<string[]>([]);

    // HOOK MEMORY: Track all tried hooks with their scores to avoid repeating failures
    const [hookHistory, setHookHistory] = useState<{ hook: string; score: number }[]>([]);

    // Helper to add log entries
    const addLog = (message: string) => {
        const timestamp = new Date().toLocaleTimeString();
        setAutoProcessLog(prev => [...prev.slice(-20), `[${timestamp}] ${message}`]);
    };

    // Hook generation rules/constraints
    const [hookRules, setHookRules] = useState({
        language: 'english', // english, taglish, tagalog, spanish, etc.
        maxWords: 0, // 0 = no limit
        tone: '', // professional, casual, urgent, playful, etc.
        mustInclude: '', // words/phrases that must be included
        mustAvoid: '', // words/phrases to avoid
        customRules: '' // any additional custom rules
    });

    const handleReconstruct = async () => {
        setLoading(true);
        setError('');
        setReconstructedHooks([]);
        setRescoreResults({});
        setWebResearchStats(null);

        try {
            // Use web-enhanced endpoint if enabled
            const endpoint = enableWebResearch ? '/api/hooks/reconstruct-web' : '/api/hooks/reconstruct';

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    hook_id: hookId,
                    count,
                    custom_hook: baseHook !== originalHook ? baseHook : undefined,
                    base_score: originalRescoreResult?.average_score,
                    enable_web_research: enableWebResearch,
                    hook_rules: hookRules
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to reconstruct hooks');
            }

            setReconstructedHooks(data.reconstructed_hooks || []);

            // Set web research stats if available
            if (data.web_research) {
                setWebResearchStats(data.web_research);
            }

            return data.reconstructed_hooks || [];
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
            return [];
        } finally {
            setLoading(false);
        }
    };

    // Automation: Keep generating and rescoring until target score is reached
    const runAutomation = async () => {
        autoModeRef.current = true;
        setAutoMode(true);
        setAutoIterationCount(0);
        setAutoStatus('Starting automation...');
        setBestHookFound(null);
        setAutoProcessLog([]);

        // Reset hook history for fresh automation run
        setHookHistory([]);
        // LOCAL history for async loop (React state doesn't update synchronously)
        // Seed with the starting hook if we have a score for it
        let localHookHistory: { hook: string; score: number }[] = [];
        if (originalRescoreResult?.average_score) {
            localHookHistory.push({
                hook: baseHook,
                score: originalRescoreResult.average_score
            });
        }

        addLog('🚀 Auto-optimization started');
        addLog(`Target score: ${targetScore}/10`);
        addLog(`Max iterations: ${maxIterations === 0 ? 'Unlimited' : maxIterations}`);
        if (localHookHistory.length > 0) {
            addLog(`📚 Seeded memory with starting hook (score: ${localHookHistory[0].score.toFixed(2)})`);
        }

        let currentBase = baseHook;
        let currentScore = originalRescoreResult?.average_score || 0;
        let iteration = 0;

        // LOCAL tracking - React state doesn't update synchronously in async loops!
        let bestScoreSoFar = currentScore;
        let bestHookSoFar = currentBase;

        addLog(`Starting score: ${currentScore.toFixed(2)}/10`);

        // maxIterations = 0 means unlimited
        while (autoModeRef.current && (maxIterations === 0 || iteration < maxIterations)) {
            iteration++;
            setAutoIterationCount(iteration);

            // Step 1: Generate new hooks
            const iterLabel = maxIterations === 0 ? `Iteration ${iteration} (unlimited)` : `Iteration ${iteration}/${maxIterations}`;
            setAutoStatus(`${iterLabel}: Generating improved hooks...`);

            addLog(`━━━━━ ITERATION ${iteration} ━━━━━`);

            try {
                // ALWAYS use fast mode for auto-optimization (web research is too slow)
                const endpoint = '/api/hooks/reconstruct';

                addLog(`⚡ Generating 10 hook variations...`);
                const startTime = Date.now();

                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        hook_id: hookId,
                        count: 10, // Generate 10 hooks for better chances
                        custom_hook: currentBase !== originalHook ? currentBase : undefined,
                        base_score: currentScore,
                        hook_rules: hookRules,
                        aggressive_mode: true, // Enable high creativity/variation
                        // HOOK MEMORY: Pass history of tried hooks so AI avoids repeating failures
                        hook_history: localHookHistory.slice(-30) // Last 30 attempts
                    }),
                });

                const elapsed = Date.now() - startTime;
                addLog(`📡 API responded in ${elapsed}ms`);

                const data = await response.json();
                if (!response.ok) {
                    addLog(`❌ API Error: ${data.error}`);
                    throw new Error(data.error);
                }

                const hooks = data.reconstructed_hooks || [];
                setReconstructedHooks(hooks);

                addLog(`✅ Generated ${hooks.length} new hooks`);

                if (hooks.length === 0) {
                    addLog('❌ No hooks generated. Stopping.');
                    setAutoStatus('No hooks generated. Stopping.');
                    break;
                }

                // Step 2: Rescore all generated hooks
                const iterLabelScore = maxIterations === 0 ? `Iteration ${iteration}` : `Iteration ${iteration}/${maxIterations}`;
                setAutoStatus(`${iterLabelScore}: Scoring ${hooks.length} hooks...`);
                addLog(`🎯 Scoring ${hooks.length} hooks (parallel)...`);
                const rescoreStartTime = Date.now();

                const rescorePromises = hooks.map(async (hook: ReconstructedHook, index: number) => {
                    addLog(`   → Scoring hook ${index + 1}...`);
                    const rescoreResponse = await fetch('/api/hooks/rescore', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            cycle_id: cycleId,  // Fixed: was hook_id, but API expects cycle_id
                            hook_text: hook.hook_text
                        }),
                    });
                    const rescoreData = await rescoreResponse.json();
                    addLog(`   ✓ Hook ${index + 1} scored: ${rescoreData.average_score?.toFixed(2) || '0.00'}/10`);
                    return { index, hook: hook.hook_text, score: rescoreData.average_score || 0 };
                });

                const scores = await Promise.all(rescorePromises);
                const rescoreElapsed = Date.now() - rescoreStartTime;
                addLog(`📊 All scores complete in ${rescoreElapsed}ms`);

                // HOOK MEMORY: Add all scored hooks to history
                scores.forEach(s => {
                    localHookHistory.push({ hook: s.hook, score: s.score });
                });
                setHookHistory([...localHookHistory]); // Update React state for UI
                addLog(`📚 Hook memory: ${localHookHistory.length} attempts tracked`);

                // Update UI with scores
                const newResults: { [key: number]: RescoreResult } = {};
                scores.forEach(s => {
                    newResults[s.index] = {
                        hook_text: s.hook,
                        average_score: s.score,
                        average_dimensions: null,
                        total_scores: 1,
                        scores: []
                    };
                    addLog(`   Hook ${s.index + 1}: ${s.score.toFixed(2)}/10`);
                });
                setRescoreResults(newResults);

                // Find the best hook
                const bestResult = scores.reduce((best, current) =>
                    current.score > best.score ? current : best,
                    { index: 0, hook: '', score: 0 }
                );

                addLog(`🏆 Best this iteration: ${bestResult.score.toFixed(2)}/10`);
                console.log(`[AUTO] Iteration ${iteration}: Best score = ${bestResult.score.toFixed(2)}`);

                // Check if we've reached the target
                if (bestResult.score >= targetScore) {
                    addLog(`🎉 TARGET REACHED! Score: ${bestResult.score.toFixed(2)}/10`);
                    addLog(`Total iterations: ${iteration}`);
                    setAutoStatus(`🎉 Target reached! Score: ${bestResult.score.toFixed(2)}/10`);
                    setBestHookFound({ hook: bestResult.hook, score: bestResult.score });
                    autoModeRef.current = false;
                    setAutoMode(false);
                    return;
                }

                // IMPORTANT: Use LOCAL variable (not React state) to track best score
                if (bestResult.score > bestScoreSoFar) {
                    addLog(`⬆️ NEW BEST: ${bestScoreSoFar.toFixed(2)} → ${bestResult.score.toFixed(2)}/10`);
                    // Update LOCAL tracking variables
                    bestScoreSoFar = bestResult.score;
                    bestHookSoFar = bestResult.hook;
                    // Update React state for UI display
                    setBestHookFound({ hook: bestResult.hook, score: bestResult.score });
                    // Use the improved hook as base for next iteration
                    currentBase = bestResult.hook;
                    currentScore = bestResult.score;
                    setBaseHook(currentBase);
                } else {
                    // This iteration didn't improve - log it but DON'T change the base
                    addLog(`⚠️ No improvement (${bestResult.score.toFixed(2)} vs best ${bestScoreSoFar.toFixed(2)})`);
                    // Keep currentBase and currentScore unchanged - don't regress!
                }

                setIterationHistory(prev => [...prev, bestResult.hook]);
                setAutoStatus(`Iteration ${iteration}: Best ${bestScoreSoFar.toFixed(2)}/10. Continuing...`);

                // Small delay before next iteration
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (err) {
                addLog(`❌ Error: ${err instanceof Error ? err.message : 'Unknown error'}`);
                setAutoStatus(`Error: ${err instanceof Error ? err.message : 'Unknown error'}`);
                break;
            }
        }

        if (iteration >= maxIterations && maxIterations > 0) {
            addLog(`⏹️ Max iterations (${maxIterations}) reached`);
            addLog(`Best score achieved: ${bestHookFound?.score.toFixed(2) || 'N/A'}/10`);
            setAutoStatus(`Max iterations (${maxIterations}) reached. Best score: ${bestHookFound?.score.toFixed(2) || 'N/A'}/10`);
        }

        autoModeRef.current = false;
        setAutoMode(false);
    };

    const stopAutomation = () => {
        autoModeRef.current = false;
        setAutoMode(false);
        setAutoStatus('Automation stopped by user.');
    };

    // Use a reconstructed hook as the new base for further iterations
    const handleUseAsBase = (hookText: string, hookIndex: number) => {
        setBaseHook(hookText);
        setEditedHook(hookText);
        setIterationHistory(prev => [...prev, hookText]);
        // Preserve the score of the selected hook so AI knows what to beat
        if (rescoreResults[hookIndex]) {
            setOriginalRescoreResult(rescoreResults[hookIndex]);
        }
        setReconstructedHooks([]);
        setRescoreResults({});
    };

    // Reset to original
    const handleResetToOriginal = () => {
        setBaseHook(originalHook);
        setEditedHook(originalHook);
        setIterationHistory([originalHook]);
        setReconstructedHooks([]);
        setRescoreResults({});
        setOriginalRescoreResult(null);
    };

    // Go back one iteration
    const handleGoBack = () => {
        if (iterationHistory.length > 1) {
            const newHistory = iterationHistory.slice(0, -1);
            const previousHook = newHistory[newHistory.length - 1];
            setIterationHistory(newHistory);
            setBaseHook(previousHook);
            setEditedHook(previousHook);
            setReconstructedHooks([]);
            setRescoreResults({});
            setOriginalRescoreResult(null);
        }
    };

    const handleRescore = async (hookIndex: number, hookText: string) => {
        setRescoring(hookIndex);
        setError('');

        try {
            const response = await fetch('/api/hooks/rescore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hook_text: hookText, cycle_id: cycleId }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to rescore hook');
            }

            setRescoreResults(prev => ({
                ...prev,
                [hookIndex]: data,
            }));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to rescore');
        } finally {
            setRescoring(null);
        }
    };

    const handleRescoreAll = async () => {
        if (reconstructedHooks.length === 0) return;

        setRescoringAll(true);
        setError('');

        try {
            const promises = reconstructedHooks.map((hook, index) =>
                fetch('/api/hooks/rescore', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ hook_text: hook.hook_text, cycle_id: cycleId }),
                })
                    .then(res => res.json())
                    .then(data => ({ index, data }))
                    .catch(err => ({ index, error: err.message }))
            );

            const results = await Promise.all(promises);

            const newResults: { [key: number]: RescoreResult } = {};
            results.forEach(result => {
                if ('data' in result && result.data && !('error' in result)) {
                    newResults[result.index] = result.data;
                }
            });

            setRescoreResults(prev => ({ ...prev, ...newResults }));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to rescore all');
        } finally {
            setRescoringAll(false);
        }
    };

    const handleRescoreOriginal = async () => {
        if (!editedHook.trim()) {
            setError('Hook text cannot be empty');
            return;
        }

        setRescoringOriginal(true);
        setError('');

        try {
            const response = await fetch('/api/hooks/rescore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hook_text: editedHook, cycle_id: cycleId }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to rescore');
            }

            setOriginalRescoreResult(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to rescore');
        } finally {
            setRescoringOriginal(false);
        }
    };

    const getScoreColor = (score: number) => {
        if (score >= 7) return 'text-green-400';
        if (score >= 5) return 'text-yellow-400';
        if (score >= 3) return 'text-orange-400';
        return 'text-red-400';
    };

    const getDimensionColor = (score: number) => {
        if (score >= 7) return 'bg-green-500';
        if (score >= 5) return 'bg-yellow-500';
        if (score >= 3) return 'bg-orange-500';
        return 'bg-red-500';
    };

    return (
        <div className="mt-6 bg-gray-800/30 border border-gray-700/50 rounded-xl p-5">
            {/* Iteration Tracker */}
            {iterationHistory.length > 1 && (
                <div className="mb-4 p-3 bg-gradient-to-r from-green-900/20 to-blue-900/20 border border-green-500/30 rounded-xl">
                    <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-medium text-green-300 flex items-center gap-2">
                            🔄 Iteration #{iterationHistory.length}
                        </h4>
                        <div className="flex gap-2">
                            <button
                                onClick={handleGoBack}
                                className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 rounded transition-colors"
                            >
                                ← Go Back
                            </button>
                            <button
                                onClick={handleResetToOriginal}
                                className="px-2 py-1 text-xs bg-red-600/30 hover:bg-red-500/30 text-red-300 rounded transition-colors"
                            >
                                Reset to Original
                            </button>
                        </div>
                    </div>
                    <div className="text-xs text-gray-400 space-y-1">
                        {iterationHistory.map((h, i) => (
                            <div key={i} className={`truncate ${i === iterationHistory.length - 1 ? 'text-white font-medium' : ''}`}>
                                {i + 1}. "{h.substring(0, 60)}..."
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Current Base Hook */}
            <div className="mb-6 p-4 bg-gradient-to-br from-blue-900/20 to-purple-900/20 border border-blue-500/30 rounded-xl">
                <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-medium text-blue-300 flex items-center gap-2">
                        ✏️ Current Base Hook {baseHook !== originalHook && <span className="text-xs text-green-400">(Modified)</span>}
                    </h4>
                    <button
                        onClick={() => setIsEditing(!isEditing)}
                        className="text-xs text-blue-400 hover:text-blue-300"
                    >
                        {isEditing ? 'Cancel' : 'Edit'}
                    </button>
                </div>

                {isEditing ? (
                    <div className="space-y-3">
                        <textarea
                            value={editedHook}
                            onChange={(e) => setEditedHook(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 bg-gray-800/50 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                            placeholder="Edit your hook..."
                        />
                        <div className="flex gap-2">
                            <button
                                onClick={() => {
                                    setBaseHook(editedHook);
                                    setIterationHistory(prev => [...prev, editedHook]);
                                    setIsEditing(false);
                                }}
                                className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white text-sm rounded-lg transition-colors"
                            >
                                ✓ Set as Base
                            </button>
                            <button
                                onClick={handleRescoreOriginal}
                                disabled={rescoringOriginal}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                            >
                                {rescoringOriginal ? (
                                    <span className="flex items-center gap-2">
                                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                        </svg>
                                        Scoring...
                                    </span>
                                ) : (
                                    '🎯 Rescore'
                                )}
                            </button>
                            <button
                                onClick={() => setEditedHook(baseHook)}
                                className="px-3 py-2 text-gray-400 hover:text-white text-sm"
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                ) : (
                    <p className="text-sm text-gray-300">&quot;{baseHook}&quot;</p>
                )}

                {originalRescoreResult && (
                    <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm text-blue-300">Score:</span>
                            <span className={`text-xl font-bold ${getScoreColor(originalRescoreResult.average_score)}`}>
                                {originalRescoreResult.average_score.toFixed(2)}/10
                            </span>
                        </div>
                        <p className="text-xs text-gray-400">
                            Based on {originalRescoreResult.total_scores} persona votes
                        </p>
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="font-semibold text-white flex items-center gap-2">
                        <span className="text-xl">🔄</span>
                        Reconstruct Hook with AI
                    </h3>
                    <p className="text-sm text-gray-400 mt-1">
                        Generate improved versions based on persona feedback
                    </p>
                </div>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-4 mb-4 flex-wrap">
                <div className="flex items-center gap-2">
                    <label htmlFor={`count-${hookId}`} className="text-sm text-gray-400">
                        Generate:
                    </label>
                    <select
                        id={`count-${hookId}`}
                        value={count}
                        onChange={(e) => setCount(Number(e.target.value))}
                        className="px-3 py-1.5 bg-gray-700/50 border border-gray-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                        disabled={loading}
                    >
                        <option value={1}>1 hook</option>
                        <option value={3}>3 hooks</option>
                        <option value={5}>5 hooks</option>
                    </select>
                </div>

                {/* Web Research Indicator */}
                <div className="flex items-center gap-1 text-sm text-blue-400">
                    🌐 <span>Web Research Active</span>
                </div>

                <button
                    onClick={handleReconstruct}
                    disabled={loading}
                    className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-sm font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading ? (
                        <span className="flex items-center gap-2">
                            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            Researching & Generating...
                        </span>
                    ) : (
                        '🌐 Generate Improved Hooks'
                    )}
                </button>

                {reconstructedHooks.length > 0 && (
                    <button
                        onClick={handleRescoreAll}
                        disabled={rescoringAll}
                        className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white text-sm font-medium rounded-lg transition-all disabled:opacity-50"
                    >
                        {rescoringAll ? (
                            <span className="flex items-center gap-2">
                                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                Scoring All...
                            </span>
                        ) : (
                            `🎯 Rescore All (${reconstructedHooks.length})`
                        )}
                    </button>
                )}
            </div>

            {/* Automation Settings Panel */}
            <div className="mb-4 p-4 bg-gradient-to-r from-orange-900/20 to-red-900/20 border border-orange-500/30 rounded-lg">
                <div className="flex items-center gap-2 mb-3">
                    <span className="text-xl">🤖</span>
                    <span className="font-semibold text-orange-300">Auto-Optimization Mode</span>
                    <span className="text-xs text-gray-400">(Keep generating until target score is reached)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    {/* Target Score */}
                    <div>
                        <label className="block text-sm text-gray-400 mb-1">Target Score</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="range"
                                min="5"
                                max="9.5"
                                step="0.5"
                                value={targetScore}
                                onChange={(e) => setTargetScore(Number(e.target.value))}
                                disabled={autoMode}
                                className="flex-1 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                            />
                            <span className="text-lg font-bold text-orange-400 w-12">{targetScore}/10</span>
                        </div>
                    </div>

                    {/* Max Iterations */}
                    <div>
                        <label className="block text-sm text-gray-400 mb-1">Max Iterations</label>
                        <select
                            value={maxIterations}
                            onChange={(e) => setMaxIterations(Number(e.target.value))}
                            disabled={autoMode}
                            className="w-full px-3 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white text-sm"
                        >
                            <option value={0}>♾️ Unlimited</option>
                            <option value={5}>5 iterations</option>
                            <option value={10}>10 iterations</option>
                            <option value={20}>20 iterations</option>
                            <option value={50}>50 iterations</option>
                            <option value={100}>100 iterations</option>
                        </select>
                    </div>

                    {/* Start/Stop Button */}
                    <div className="flex items-end">
                        {!autoMode ? (
                            <button
                                onClick={runAutomation}
                                disabled={loading}
                                className="w-full px-4 py-2 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white font-medium rounded-lg transition-all disabled:opacity-50"
                            >
                                🚀 Start Auto-Optimization
                            </button>
                        ) : (
                            <button
                                onClick={stopAutomation}
                                className="w-full px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium rounded-lg transition-all"
                            >
                                ⏹️ Stop Automation
                            </button>
                        )}
                    </div>
                </div>

                {/* Hook Generation Rules */}
                <details className="mb-4">
                    <summary className="cursor-pointer text-sm text-purple-400 hover:text-purple-300 flex items-center gap-2">
                        <span>📝</span>
                        <span>Hook Generation Rules</span>
                        <span className="text-xs text-gray-500">(click to expand)</span>
                    </summary>
                    <div className="mt-3 p-3 bg-gray-800/50 rounded-lg space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {/* Language */}
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Language</label>
                                <select
                                    value={hookRules.language}
                                    onChange={(e) => setHookRules({ ...hookRules, language: e.target.value })}
                                    disabled={autoMode}
                                    className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm"
                                >
                                    <option value="english">English</option>
                                    <option value="taglish">Taglish (Tagalog + English)</option>
                                    <option value="tagalog">Tagalog</option>
                                    <option value="spanish">Spanish</option>
                                    <option value="french">French</option>
                                    <option value="german">German</option>
                                </select>
                            </div>

                            {/* Max Words */}
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Max Words</label>
                                <select
                                    value={hookRules.maxWords}
                                    onChange={(e) => setHookRules({ ...hookRules, maxWords: Number(e.target.value) })}
                                    disabled={autoMode}
                                    className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm"
                                >
                                    <option value={0}>No limit</option>
                                    <option value={10}>10 words max</option>
                                    <option value={15}>15 words max</option>
                                    <option value={20}>20 words max</option>
                                    <option value={25}>25 words max</option>
                                    <option value={30}>30 words max</option>
                                </select>
                            </div>

                            {/* Tone */}
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Tone</label>
                                <select
                                    value={hookRules.tone}
                                    onChange={(e) => setHookRules({ ...hookRules, tone: e.target.value })}
                                    disabled={autoMode}
                                    className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm"
                                >
                                    <option value="">Any tone</option>
                                    <option value="professional">Professional</option>
                                    <option value="casual">Casual/Friendly</option>
                                    <option value="urgent">Urgent/FOMO</option>
                                    <option value="playful">Playful/Fun</option>
                                    <option value="inspirational">Inspirational</option>
                                    <option value="bold">Bold/Provocative</option>
                                    <option value="empathetic">Empathetic/Understanding</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {/* Must Include */}
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Must Include (comma-separated)</label>
                                <input
                                    type="text"
                                    value={hookRules.mustInclude}
                                    onChange={(e) => setHookRules({ ...hookRules, mustInclude: e.target.value })}
                                    disabled={autoMode}
                                    placeholder="e.g., free, limited, today"
                                    className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm placeholder-gray-500"
                                />
                            </div>

                            {/* Must Avoid */}
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Must Avoid (comma-separated)</label>
                                <input
                                    type="text"
                                    value={hookRules.mustAvoid}
                                    onChange={(e) => setHookRules({ ...hookRules, mustAvoid: e.target.value })}
                                    disabled={autoMode}
                                    placeholder="e.g., cheap, discount, hurry"
                                    className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm placeholder-gray-500"
                                />
                            </div>
                        </div>

                        {/* Custom Rules */}
                        <div>
                            <label className="block text-xs text-gray-400 mb-1">Custom Rules</label>
                            <textarea
                                value={hookRules.customRules}
                                onChange={(e) => setHookRules({ ...hookRules, customRules: e.target.value })}
                                disabled={autoMode}
                                placeholder="Add any custom rules, e.g., 'Start with a question', 'Use numbers', 'No emojis', etc."
                                rows={2}
                                className="w-full px-2 py-1.5 bg-gray-700/50 border border-gray-600 rounded text-white text-sm placeholder-gray-500 resize-none"
                            />
                        </div>
                    </div>
                </details>

                {/* Automation Status */}
                {(autoMode || autoStatus) && (
                    <div className="space-y-2">
                        {autoMode && (
                            <div className="flex items-center gap-3">
                                <div className="animate-spin h-5 w-5 border-2 border-orange-500 border-t-transparent rounded-full"></div>
                                <span className="text-orange-300">Iteration {autoIterationCount}/{maxIterations}</span>
                                <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-orange-500 to-red-500 transition-all"
                                        style={{ width: `${(autoIterationCount / maxIterations) * 100}%` }}
                                    ></div>
                                </div>
                            </div>
                        )}
                        <div className={`text-sm ${autoStatus.includes('🎉') ? 'text-green-400' : 'text-gray-400'}`}>
                            {autoStatus}
                        </div>
                        {bestHookFound && (
                            <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-yellow-400">🏆</span>
                                    <span className="text-sm text-gray-300">Best Hook Found:</span>
                                    <span className={`px-2 py-0.5 text-xs rounded-full ${bestHookFound.score >= targetScore
                                        ? 'bg-green-500/20 text-green-400'
                                        : 'bg-yellow-500/20 text-yellow-400'
                                        }`}>
                                        {bestHookFound.score.toFixed(2)}/10
                                    </span>
                                </div>
                                <p className="text-white text-sm">"{bestHookFound.hook}"</p>
                            </div>
                        )}

                        {/* Process Log */}
                        {autoProcessLog.length > 0 && (
                            <div className="mt-3 p-3 bg-gray-900/80 rounded-lg border border-gray-700 max-h-48 overflow-y-auto">
                                <div className="flex items-center gap-2 mb-2 sticky top-0 bg-gray-900/80">
                                    <span className="text-xs text-gray-400">📋 Process Log</span>
                                    <span className="text-xs text-gray-600">({autoProcessLog.length} entries)</span>
                                </div>
                                <div className="space-y-0.5 font-mono text-xs">
                                    {autoProcessLog.map((log, i) => (
                                        <div
                                            key={i}
                                            className={`${log.includes('🎉') ? 'text-green-400' :
                                                log.includes('❌') ? 'text-red-400' :
                                                    log.includes('🏆') ? 'text-yellow-400' :
                                                        log.includes('━━━') ? 'text-orange-400 font-bold' :
                                                            'text-gray-400'
                                                }`}
                                        >
                                            {log}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {error && (
                <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg text-sm mb-4">
                    {error}
                </div>
            )}

            {/* Reconstructed Hooks */}
            {reconstructedHooks.length > 0 && (
                <div className="space-y-4">
                    {/* Web Research Stats */}
                    {webResearchStats && (
                        <div className="p-4 bg-gradient-to-r from-blue-900/30 to-cyan-900/30 border border-blue-500/30 rounded-lg">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-blue-300 font-bold text-lg">🌐 Massive Web Research Complete</span>
                            </div>
                            <div className="grid grid-cols-4 gap-4 text-sm">
                                <div className="text-center">
                                    <div className="text-2xl font-bold text-cyan-400">{webResearchStats.sources_searched}+</div>
                                    <div className="text-gray-400">Sources Searched</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-2xl font-bold text-green-400">{webResearchStats.competitor_hooks_found}</div>
                                    <div className="text-gray-400">Competitor Hooks</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-2xl font-bold text-yellow-400">{webResearchStats.insights_found}</div>
                                    <div className="text-gray-400">Market Insights</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-2xl font-bold text-purple-400">{webResearchStats.examples_found}</div>
                                    <div className="text-gray-400">Ad Examples</div>
                                </div>
                            </div>
                        </div>
                    )}

                    <h4 className="text-sm font-medium text-gray-300">
                        ✅ Generated {reconstructedHooks.length} improved hooks:
                    </h4>

                    {reconstructedHooks.map((hook, index) => (
                        <div
                            key={index}
                            className="bg-gray-900/50 border border-gray-700/50 rounded-lg overflow-hidden"
                        >
                            <div className="p-4">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="inline-block px-2 py-0.5 text-xs bg-green-500/20 text-green-400 rounded-full">
                                                Version {index + 1}
                                            </span>
                                            {rescoreResults[index] && (
                                                <span className={`px-2 py-0.5 text-xs rounded-full ${rescoreResults[index].average_score >= 6
                                                    ? 'bg-green-500/20 text-green-400'
                                                    : rescoreResults[index].average_score >= 4
                                                        ? 'bg-yellow-500/20 text-yellow-400'
                                                        : 'bg-red-500/20 text-red-400'
                                                    }`}>
                                                    Score: {rescoreResults[index].average_score.toFixed(2)}/10
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-white font-medium">
                                            &quot;{hook.hook_text}&quot;
                                        </p>
                                    </div>
                                    <div className="flex gap-2 flex-wrap">
                                        {/* USE AS BASE - Main new feature */}
                                        <button
                                            onClick={() => handleUseAsBase(hook.hook_text, index)}
                                            className="px-3 py-1.5 text-xs bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-500 hover:to-teal-500 text-white rounded-lg transition-colors font-medium"
                                        >
                                            🔄 Use as Base
                                        </button>
                                        <button
                                            onClick={() => navigator.clipboard.writeText(hook.hook_text)}
                                            className="px-3 py-1.5 text-xs bg-gray-700/50 hover:bg-gray-600/50 text-gray-300 rounded-lg transition-colors"
                                        >
                                            📋 Copy
                                        </button>
                                        <button
                                            onClick={() => handleRescore(index, hook.hook_text)}
                                            disabled={rescoring === index}
                                            className="px-3 py-1.5 text-xs bg-blue-600/50 hover:bg-blue-500/50 text-blue-200 rounded-lg transition-colors disabled:opacity-50"
                                        >
                                            {rescoring === index ? (
                                                <span className="flex items-center gap-1">
                                                    <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                                    </svg>
                                                    Scoring...
                                                </span>
                                            ) : (
                                                '🎯 Rescore'
                                            )}
                                        </button>
                                    </div>
                                </div>

                                {/* Improvements */}
                                <div className="mt-3 p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg">
                                    <p className="text-sm text-purple-300">
                                        <span className="font-medium">💡 Improvements:</span> {hook.improvements}
                                    </p>
                                </div>

                                {/* Rescore Results */}
                                {rescoreResults[index] && (
                                    <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                                        <div className="flex items-center justify-between mb-3">
                                            <h5 className="text-sm font-medium text-blue-300">
                                                🎯 Rescore Results ({rescoreResults[index].total_scores} personas)
                                            </h5>
                                            <span className={`text-2xl font-bold ${getScoreColor(rescoreResults[index].average_score)}`}>
                                                {rescoreResults[index].average_score.toFixed(2)}
                                            </span>
                                        </div>

                                        {rescoreResults[index].average_dimensions && (
                                            <div className="grid grid-cols-2 gap-2 mb-4">
                                                {Object.entries(rescoreResults[index].average_dimensions!).map(([key, value]) => (
                                                    <div key={key} className="flex items-center gap-2">
                                                        <span className="text-xs text-gray-400 w-24 truncate">{key.replace('_', ' ')}</span>
                                                        <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                                                            <div
                                                                className={`h-full ${getDimensionColor(value)} transition-all`}
                                                                style={{ width: `${value * 10}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-xs text-gray-400 w-6">{value.toFixed(1)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <div className="flex flex-wrap gap-2">
                                            {rescoreResults[index].scores.slice(0, 5).map((s, i) => (
                                                <span key={i} className={`px-2 py-1 text-xs rounded-lg ${s.score >= 6 ? 'bg-green-500/20 text-green-300' :
                                                    s.score >= 4 ? 'bg-yellow-500/20 text-yellow-300' :
                                                        'bg-red-500/20 text-red-300'
                                                    }`}>
                                                    {s.persona_name.split(' ')[0]}: {s.score.toFixed(1)}
                                                </span>
                                            ))}
                                            {rescoreResults[index].scores.length > 5 && (
                                                <span className="px-2 py-1 text-xs text-gray-500">
                                                    +{rescoreResults[index].scores.length - 5} more
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Source Toggle */}
                                <button
                                    onClick={() => setExpanded(expanded === index ? null : index)}
                                    className="mt-3 text-sm text-gray-400 hover:text-gray-300 flex items-center gap-1"
                                >
                                    <span>{expanded === index ? '▼' : '▶'}</span>
                                    View source feedback ({hook.source_personas.length} personas)
                                </button>
                            </div>

                            {/* Source Personas */}
                            {expanded === index && hook.source_personas.length > 0 && (
                                <div className="border-t border-gray-700/50 px-4 py-3 bg-gray-800/30">
                                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">
                                        Based on feedback from:
                                    </p>
                                    <div className="space-y-3 max-h-60 overflow-y-auto">
                                        {hook.source_personas.map((persona, pIndex) => (
                                            <div key={pIndex} className="bg-gray-700/30 rounded-lg p-3">
                                                <div className="flex items-start gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                                                        {persona.name.charAt(0)}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <p className="text-sm font-medium text-white">
                                                                {persona.name}
                                                            </p>
                                                            {persona.occupation && (
                                                                <span className="text-xs text-gray-500">
                                                                    {persona.occupation}
                                                                </span>
                                                            )}
                                                            {persona.score !== undefined && (
                                                                <span className={`px-1.5 py-0.5 text-xs rounded ${persona.score >= 6
                                                                    ? 'bg-green-500/20 text-green-400'
                                                                    : persona.score >= 4
                                                                        ? 'bg-yellow-500/20 text-yellow-400'
                                                                        : 'bg-red-500/20 text-red-400'
                                                                    }`}>
                                                                    {persona.score.toFixed(1)}/10
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-400 mt-2">
                                                            <span className="text-yellow-400 font-medium">Why:</span> {persona.reasoning}
                                                        </p>
                                                        <p className="text-xs text-green-300 mt-1">
                                                            <span className="font-medium">💡</span> {persona.suggestion}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Original Hook Reference */}
            {baseHook !== originalHook && (
                <div className="mt-4 p-3 bg-gray-700/30 rounded-lg">
                    <p className="text-xs text-gray-500">
                        <span className="font-medium">Original:</span> &quot;{originalHook}&quot;
                    </p>
                </div>
            )}
        </div>
    );
}
