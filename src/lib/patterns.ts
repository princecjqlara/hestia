// Pattern Recognition Utility for Hook Analysis
// Extracts patterns from hook text for ML-like learning

export interface HookPattern {
    structure: 'question' | 'statement' | 'command' | 'story' | 'shocking' | 'comparison';
    primary_emotion: 'fear' | 'desire' | 'curiosity' | 'urgency' | 'greed' | 'pride' | 'belonging' | 'trust';
    secondary_emotion?: string;
    word_count: number;
    has_number: boolean;
    has_timeframe: boolean;
    has_money_reference: boolean;
    has_question_mark: boolean;
    has_call_to_action: boolean;
    opening_type: 'you' | 'what' | 'how' | 'why' | 'stop' | 'imagine' | 'number' | 'other';
    power_words: string[];
}

// Power words that typically boost engagement
const POWER_WORDS = {
    urgency: ['now', 'today', 'limited', 'hurry', 'fast', 'quick', 'instant', 'immediately', 'deadline', 'last chance'],
    fear: ['warning', 'danger', 'risk', 'mistake', 'avoid', 'never', 'loss', 'fail', 'wrong', 'problem'],
    desire: ['secret', 'discover', 'unlock', 'exclusive', 'proven', 'guaranteed', 'amazing', 'incredible', 'transform'],
    curiosity: ['why', 'how', 'what if', 'truth', 'revealed', 'hidden', 'unknown', 'mystery', 'surprising'],
    greed: ['free', 'bonus', 'save', 'discount', 'profit', 'earn', 'wealth', 'rich', 'money', 'income'],
    trust: ['proven', 'guaranteed', 'tested', 'certified', 'official', 'expert', 'professional', 'trusted'],
};

// Emotion detection patterns
const EMOTION_PATTERNS = {
    fear: /\b(afraid|scared|worry|lose|miss out|don't|never|mistake|wrong|fail|risk|danger|warning)\b/i,
    desire: /\b(want|dream|imagine|achieve|success|better|improve|transform|become|get)\b/i,
    curiosity: /\b(why|how|what|discover|secret|truth|revealed|hidden|learn|find out)\b/i,
    urgency: /\b(now|today|limited|hurry|fast|quick|deadline|last|final|ending)\b/i,
    greed: /\b(free|save|earn|profit|money|cash|income|wealth|rich|bonus|discount)\b/i,
    pride: /\b(proud|best|top|elite|exclusive|successful|winner|champion|leader)\b/i,
    belonging: /\b(join|community|together|everyone|we|us|team|family|member)\b/i,
    trust: /\b(proven|guaranteed|trusted|certified|expert|professional|tested|safe)\b/i,
};

// Structure detection patterns
const STRUCTURE_PATTERNS = {
    question: /\?$/,
    command: /^(stop|start|get|try|discover|learn|find|join|click|watch|read|download)\b/i,
    shocking: /^(warning|breaking|shocking|unbelievable|you won't believe)/i,
    story: /^(i |my |when i|i was|i used to|years ago)/i,
    comparison: /\b(vs|versus|better than|unlike|compared to|instead of)\b/i,
};

// Timeframe patterns
const TIMEFRAME_PATTERNS = /\b(\d+\s*(days?|weeks?|months?|years?|hours?|minutes?)|in\s+\d+|within\s+\d+|by\s+\d+)\b/i;

// Money patterns
const MONEY_PATTERNS = /(\$\d+|\d+\s*dollars?|\d+k|\d+\s*pesos?|₱\d+|\bfree\b|\bsave\b)/i;

// CTA patterns
const CTA_PATTERNS = /\b(click|tap|get|try|start|join|sign up|subscribe|download|watch|learn more|find out)\b/i;

export function extractPatterns(hookText: string): HookPattern {
    const text = hookText.trim();
    const lowerText = text.toLowerCase();
    const words = text.split(/\s+/);
    const firstWord = words[0]?.toLowerCase() || '';

    // Detect structure
    let structure: HookPattern['structure'] = 'statement';
    if (STRUCTURE_PATTERNS.question.test(text)) {
        structure = 'question';
    } else if (STRUCTURE_PATTERNS.command.test(text)) {
        structure = 'command';
    } else if (STRUCTURE_PATTERNS.shocking.test(text)) {
        structure = 'shocking';
    } else if (STRUCTURE_PATTERNS.story.test(text)) {
        structure = 'story';
    } else if (STRUCTURE_PATTERNS.comparison.test(text)) {
        structure = 'comparison';
    }

    // Detect primary emotion (highest match count)
    const emotionScores: { [key: string]: number } = {};
    for (const [emotion, pattern] of Object.entries(EMOTION_PATTERNS)) {
        const matches = lowerText.match(new RegExp(pattern.source, 'gi'));
        emotionScores[emotion] = matches ? matches.length : 0;
    }

    const sortedEmotions = Object.entries(emotionScores)
        .filter(([_, score]) => score > 0)
        .sort((a, b) => b[1] - a[1]);

    const primary_emotion = (sortedEmotions[0]?.[0] || 'desire') as HookPattern['primary_emotion'];
    const secondary_emotion = sortedEmotions[1]?.[0];

    // Detect opening type
    let opening_type: HookPattern['opening_type'] = 'other';
    if (/^you\b/i.test(firstWord)) opening_type = 'you';
    else if (/^what\b/i.test(firstWord)) opening_type = 'what';
    else if (/^how\b/i.test(firstWord)) opening_type = 'how';
    else if (/^why\b/i.test(firstWord)) opening_type = 'why';
    else if (/^stop\b/i.test(firstWord)) opening_type = 'stop';
    else if (/^imagine\b/i.test(firstWord)) opening_type = 'imagine';
    else if (/^\d/.test(firstWord)) opening_type = 'number';

    // Find power words used
    const power_words: string[] = [];
    for (const [category, wordList] of Object.entries(POWER_WORDS)) {
        for (const word of wordList) {
            if (lowerText.includes(word)) {
                power_words.push(word);
            }
        }
    }

    return {
        structure,
        primary_emotion,
        secondary_emotion,
        word_count: words.length,
        has_number: /\d+/.test(text),
        has_timeframe: TIMEFRAME_PATTERNS.test(text),
        has_money_reference: MONEY_PATTERNS.test(text),
        has_question_mark: text.includes('?'),
        has_call_to_action: CTA_PATTERNS.test(text),
        opening_type,
        power_words: [...new Set(power_words)], // Remove duplicates
    };
}

// Analyze patterns and return effectiveness insights
export interface PatternInsight {
    pattern_type: string;
    pattern_value: string;
    average_score: number;
    usage_count: number;
    recommendation: 'use' | 'avoid' | 'neutral';
    score_impact: number; // Positive = helps, negative = hurts
}

export function generatePatternInsights(
    patterns: Array<{ pattern: HookPattern; score: number }>
): PatternInsight[] {
    if (patterns.length === 0) return [];

    const baselineScore = patterns.reduce((sum, p) => sum + p.score, 0) / patterns.length;
    const insights: PatternInsight[] = [];

    // Analyze each pattern dimension
    const dimensions: { type: string; getValue: (p: HookPattern) => string }[] = [
        { type: 'structure', getValue: p => p.structure },
        { type: 'emotion', getValue: p => p.primary_emotion },
        { type: 'opening', getValue: p => p.opening_type },
        { type: 'feature', getValue: p => p.has_number ? 'has_number' : 'no_number' },
        { type: 'feature', getValue: p => p.has_timeframe ? 'has_timeframe' : 'no_timeframe' },
        { type: 'feature', getValue: p => p.has_question_mark ? 'question' : 'no_question' },
    ];

    for (const dim of dimensions) {
        const grouped: { [value: string]: number[] } = {};

        for (const { pattern, score } of patterns) {
            const value = dim.getValue(pattern);
            if (!grouped[value]) grouped[value] = [];
            grouped[value].push(score);
        }

        for (const [value, scores] of Object.entries(grouped)) {
            const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
            const scoreImpact = avgScore - baselineScore;

            insights.push({
                pattern_type: dim.type,
                pattern_value: value,
                average_score: Math.round(avgScore * 100) / 100,
                usage_count: scores.length,
                recommendation: scoreImpact > 0.3 ? 'use' : scoreImpact < -0.3 ? 'avoid' : 'neutral',
                score_impact: Math.round(scoreImpact * 100) / 100,
            });
        }
    }

    // Sort by score impact (best patterns first)
    return insights.sort((a, b) => b.score_impact - a.score_impact);
}

// Generate prompt addition based on pattern insights
export function generatePatternPrompt(insights: PatternInsight[]): string {
    const usePatterns = insights.filter(i => i.recommendation === 'use').slice(0, 5);
    const avoidPatterns = insights.filter(i => i.recommendation === 'avoid').slice(0, 3);

    if (usePatterns.length === 0 && avoidPatterns.length === 0) {
        return '';
    }

    let prompt = '\n📊 PATTERN INTELLIGENCE (Based on historical performance):\n';

    if (usePatterns.length > 0) {
        prompt += '✅ PATTERNS THAT WORK (+score boost):\n';
        for (const p of usePatterns) {
            prompt += `- ${p.pattern_value}: +${p.score_impact.toFixed(2)} avg improvement\n`;
        }
    }

    if (avoidPatterns.length > 0) {
        prompt += '❌ PATTERNS TO AVOID (lower scores):\n';
        for (const p of avoidPatterns) {
            prompt += `- ${p.pattern_value}: ${p.score_impact.toFixed(2)} avg impact\n`;
        }
    }

    prompt += 'Use the successful patterns above to maximize your hook score!\n';

    return prompt;
}
