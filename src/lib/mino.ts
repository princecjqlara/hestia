/**
 * Mino AI (TinyFish) Client Library
 * Provides web access capabilities with advanced chunking and parallel API key rotation
 */

const MINO_API_URL = 'https://mino.ai/v1/automation/run-sse';

// API keys for rotation (parallel requests)
const MINO_API_KEYS = [
    'sk-mino-WXM7MGkmjxEpa_9HKORAVAoDr-oex-19',
    'sk-mino-HCNZCqK7UDVoM_GPXKJqqhfxIol1DA22',
    'sk-mino-8EjC-A3gdKAy1136G-rB_-iPNVbJ36Un',
    'sk-mino-lG-Wwcksho-0Etts5Qd_DdCdK9lvMfAp',
    'sk-mino-z9K6fjnF41D-F3kEgdL78U6p7zPZdXA-',
    'sk-mino-PVSciXl_8O3WXH-rThxuoNq6HFyepEzv',
    'sk-mino-DEcHVypQuz9EyE2-SVNG7kSBZ9E7ezdS',
    'sk-mino-XfihQzTwn38uO3ejL4_vPTtut9pB8r7k',
    'sk-mino-ImNo6PZnJ5Rt2snBIU97syNpBU-FlXaZ',
    'sk-mino-G59t9VzTGVhAkaeDXRs5lKTUx7md7flC',
];

let apiKeyIndex = 0;

function getNextApiKey(): string {
    const key = MINO_API_KEYS[apiKeyIndex];
    apiKeyIndex = (apiKeyIndex + 1) % MINO_API_KEYS.length;
    return key;
}

export interface MinoWebResult {
    success: boolean;
    data?: any;
    error?: string;
    url: string;
    goal: string;
}

export interface MinoChunk {
    content: string;
    index: number;
    total: number;
}

/**
 * Parse SSE response from Mino API
 */
function parseSSEResponse(text: string): any {
    const lines = text.split('\n');
    let lastData = null;

    for (const line of lines) {
        if (line.startsWith('data: ')) {
            try {
                const jsonStr = line.substring(6);
                const parsed = JSON.parse(jsonStr);
                if (parsed.type === 'COMPLETE' || parsed.resultJson) {
                    lastData = parsed;
                }
            } catch (e) {
                // Continue parsing
            }
        }
    }

    return lastData;
}

/**
 * Make a single web request using Mino AI
 */
export async function minoWebRequest(url: string, goal: string): Promise<MinoWebResult> {
    const apiKey = getNextApiKey();

    try {
        console.log(`[MINO] Requesting: ${url} | Goal: ${goal.substring(0, 50)}...`);

        const response = await fetch(MINO_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': apiKey,
            },
            body: JSON.stringify({
                url,
                goal,
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            console.error(`[MINO] Error ${response.status}: ${error}`);
            return {
                success: false,
                error: `HTTP ${response.status}: ${error}`,
                url,
                goal,
            };
        }

        const text = await response.text();
        const result = parseSSEResponse(text);

        if (result && result.resultJson) {
            console.log(`[MINO] Success for: ${url}`);
            return {
                success: true,
                data: result.resultJson,
                url,
                goal,
            };
        }

        return {
            success: false,
            error: 'No result in response',
            url,
            goal,
        };
    } catch (error) {
        console.error(`[MINO] Exception:`, error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
            url,
            goal,
        };
    }
}

/**
 * Make parallel web requests using multiple API keys
 * 10 API keys × 2 concurrent per key = 20 parallel requests at a time
 */
export async function minoParallelWebRequests(
    requests: { url: string; goal: string }[]
): Promise<MinoWebResult[]> {
    const CONCURRENT_PER_KEY = 2;
    const MAX_CONCURRENT = MINO_API_KEYS.length * CONCURRENT_PER_KEY; // 10 keys × 2 = 20 concurrent

    console.log(`[MINO] Starting ${requests.length} requests with ${MAX_CONCURRENT} concurrent connections...`);

    const results: MinoWebResult[] = [];

    // Process in batches of 20 for maximum parallelism
    for (let i = 0; i < requests.length; i += MAX_CONCURRENT) {
        const batch = requests.slice(i, i + MAX_CONCURRENT);
        const batchNum = Math.floor(i / MAX_CONCURRENT) + 1;
        const totalBatches = Math.ceil(requests.length / MAX_CONCURRENT);

        console.log(`[MINO] Batch ${batchNum}/${totalBatches}: Processing ${batch.length} requests...`);

        const batchPromises = batch.map((req, index) => {
            // Distribute across API keys (each key handles 2 requests)
            const keyIndex = Math.floor(index / CONCURRENT_PER_KEY) % MINO_API_KEYS.length;
            return minoWebRequestWithKey(req.url, req.goal, MINO_API_KEYS[keyIndex]);
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        const successCount = batchResults.filter(r => r.success).length;
        console.log(`[MINO] Batch ${batchNum} complete: ${successCount}/${batch.length} successful`);
    }

    const totalSuccess = results.filter(r => r.success).length;
    console.log(`[MINO] All batches complete: ${totalSuccess}/${requests.length} successful`);

    return results;
}

async function minoWebRequestWithKey(url: string, goal: string, apiKey: string): Promise<MinoWebResult> {
    try {
        // Add 30 second timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const response = await fetch(MINO_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': apiKey,
            },
            body: JSON.stringify({ url, goal }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            const error = await response.text();
            return { success: false, error: `HTTP ${response.status}: ${error}`, url, goal };
        }

        const text = await response.text();
        const result = parseSSEResponse(text);

        if (result && result.resultJson) {
            return { success: true, data: result.resultJson, url, goal };
        }

        return { success: false, error: 'No result in response', url, goal };
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        const isTimeout = errorMsg.includes('aborted') || errorMsg.includes('abort');
        return {
            success: false,
            error: isTimeout ? 'Request timeout (30s)' : errorMsg,
            url,
            goal,
        };
    }
}

/**
 * Chunk large text content for processing
 */
export function chunkContent(content: string, maxChunkSize: number = 4000): MinoChunk[] {
    const chunks: MinoChunk[] = [];

    // Split by paragraphs first
    const paragraphs = content.split(/\n\n+/);
    let currentChunk = '';
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
        if (currentChunk.length + paragraph.length + 2 > maxChunkSize) {
            // Save current chunk and start new one
            if (currentChunk.trim()) {
                chunks.push({
                    content: currentChunk.trim(),
                    index: chunkIndex++,
                    total: 0, // Will be set after
                });
            }
            currentChunk = paragraph;
        } else {
            currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
        }
    }

    // Add remaining content
    if (currentChunk.trim()) {
        chunks.push({
            content: currentChunk.trim(),
            index: chunkIndex,
            total: 0,
        });
    }

    // Set total count
    const total = chunks.length;
    chunks.forEach(chunk => (chunk.total = total));

    console.log(`[MINO] Chunked content into ${total} chunks (max ${maxChunkSize} chars each)`);
    return chunks;
}

/**
 * Research a topic using web search and extraction
 */
export async function minoResearch(query: string, numSources: number = 3): Promise<{
    summary: string;
    sources: { url: string; content: string }[];
}> {
    console.log(`[MINO] Researching: "${query}" with ${numSources} sources`);

    // First, get search results
    const searchResult = await minoWebRequest(
        'https://www.google.com/search?q=' + encodeURIComponent(query),
        `Extract the top ${numSources} search result URLs. Return as JSON: {"urls": ["url1", "url2", ...]}`
    );

    if (!searchResult.success || !searchResult.data?.urls) {
        console.log('[MINO] Search failed, using fallback research approach');
        // Fallback: direct search query analysis
        return {
            summary: `Unable to perform web research for: ${query}`,
            sources: [],
        };
    }

    const urls: string[] = searchResult.data.urls.slice(0, numSources);

    // Extract content from each URL in parallel
    const extractionRequests = urls.map(url => ({
        url,
        goal: 'Extract the main content of this page. Focus on key information, facts, and insights. Return as JSON: {"title": "...", "content": "...", "keyPoints": ["..."]}'
    }));

    const extractions = await minoParallelWebRequests(extractionRequests);

    const sources = extractions
        .filter(e => e.success && e.data)
        .map(e => ({
            url: e.url,
            content: typeof e.data === 'object'
                ? (e.data.content || JSON.stringify(e.data))
                : String(e.data)
        }));

    // Combine into summary
    const allContent = sources.map(s => s.content).join('\n\n---\n\n');
    const chunks = chunkContent(allContent, 3000);

    return {
        summary: chunks.map(c => c.content).join('\n\n'),
        sources,
    };
}

/**
 * Extract structured data from a URL
 */
export async function minoExtract(url: string, schema: string): Promise<any> {
    const result = await minoWebRequest(
        url,
        `Extract data matching this schema: ${schema}. Return as valid JSON.`
    );

    return result.success ? result.data : null;
}

/**
 * Scrape multiple URLs for competitive/market analysis
 */
export async function minoCompetitiveAnalysis(
    urls: string[],
    focusArea: string
): Promise<{ url: string; analysis: any }[]> {
    console.log(`[MINO] Analyzing ${urls.length} competitors for: ${focusArea}`);

    const requests = urls.map(url => ({
        url,
        goal: `Analyze this page focusing on: ${focusArea}. Extract key insights about their approach, messaging, unique selling points, and tactics. Return as JSON with fields: {messaging, usps, tactics, strengths, weaknesses}`
    }));

    const results = await minoParallelWebRequests(requests);

    return results
        .filter(r => r.success)
        .map(r => ({
            url: r.url,
            analysis: r.data,
        }));
}

/**
 * MASSIVE parallel research - 200+ sources using all 10 API keys
 * Performs multiple waves of searches and extractions
 */
export async function minoResearchHooks(
    industry: string,
    targetAudience: string
): Promise<{ hooks: string[]; insights: string[]; sourcesSearched: number }> {
    console.log(`[MINO] Starting MASSIVE research for: ${industry} targeting ${targetAudience}`);
    console.log(`[MINO] Will search 200+ sources across multiple waves...`);

    const allHooks: string[] = [];
    const allInsights: string[] = [];
    let totalSourcesSearched = 0;

    // WAVE 1: Generate 50 diverse search queries
    const searchQueries = [
        // Industry-specific ad hooks
        `best ${industry} ad hooks examples`,
        `${industry} Facebook ad copy examples 2024`,
        `${industry} Instagram ad headlines`,
        `${industry} TikTok ad hooks viral`,
        `${industry} YouTube ad scripts`,
        `high converting ${industry} headlines`,
        `${industry} marketing hooks that work`,
        `${industry} ad copy swipe file`,
        `${industry} landing page headlines`,
        `${industry} email subject lines high open rate`,

        // Target audience specific
        `ads targeting ${targetAudience}`,
        `marketing to ${targetAudience} examples`,
        `${targetAudience} pain points marketing`,
        `what ${targetAudience} want to buy`,
        `${targetAudience} buying triggers`,

        // Copywriting techniques
        `power words for ${industry} ads`,
        `emotional triggers ${industry} marketing`,
        `urgency hooks ${industry}`,
        `curiosity hooks advertising`,
        `FOMO marketing examples ${industry}`,

        // Competitor research
        `top ${industry} advertisers`,
        `${industry} brand ad examples`,
        `successful ${industry} campaigns`,
        `${industry} ad creative examples`,
        `${industry} marketing case studies`,

        // Platform specific
        `${industry} Google ads headlines`,
        `${industry} LinkedIn ad copy`,
        `${industry} Pinterest ad examples`,
        `${industry} Twitter ad copy`,
        `${industry} native ad headlines`,

        // Conversion focused
        `highest converting ${industry} ads`,
        `${industry} ads with best CTR`,
        `${industry} direct response copy`,
        `${industry} sales page headlines`,
        `${industry} webinar titles that convert`,

        // Specific formats
        `${industry} video ad hooks`,
        `${industry} carousel ad copy`,
        `${industry} story ad examples`,
        `${industry} lead magnet headlines`,
        `${industry} offer headlines`,

        // Year-specific and trending
        `${industry} ad trends 2024`,
        `${industry} marketing trends`,
        `viral ${industry} ads`,
        `${industry} ads gone viral`,
        `best ${industry} commercials`,

        // Psychology-based
        `${industry} persuasion techniques`,
        `${industry} social proof examples`,
        `${industry} scarcity marketing`,
        `${industry} authority marketing`,
    ];

    console.log(`[MINO] Wave 1: Searching ${searchQueries.length} queries in parallel...`);

    // Execute all searches in parallel using all 10 API keys
    const searchRequests = searchQueries.map(query => ({
        url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        goal: 'Extract the top 10 search result URLs. Return as JSON: {"urls": [...]}'
    }));

    const searchResults = await minoParallelWebRequests(searchRequests);

    // Collect all URLs
    const allUrls: string[] = [];
    searchResults.forEach(r => {
        if (r.success && r.data?.urls) {
            allUrls.push(...r.data.urls);
        }
    });

    // Dedupe URLs
    const uniqueUrls = [...new Set(allUrls)];
    console.log(`[MINO] Found ${uniqueUrls.length} unique URLs from searches`);

    // WAVE 2: Extract content from first batch of URLs (100 at a time)
    const batch1Urls = uniqueUrls.slice(0, 100);
    const batch2Urls = uniqueUrls.slice(100, 200);

    console.log(`[MINO] Wave 2: Extracting from ${batch1Urls.length} URLs (batch 1)...`);

    const extractionGoal = `Extract ALL marketing hooks, headlines, ad copy, taglines, and slogans from this page. 
    Focus on: ${industry} and appeal to ${targetAudience}.
    Return as JSON: {
        "hooks": ["hook1", "hook2", ...], 
        "insights": ["insight about what works", ...],
        "techniques": ["technique used", ...]
    }`;

    const batch1Requests = batch1Urls.map(url => ({ url, goal: extractionGoal }));
    const batch1Results = await minoParallelWebRequests(batch1Requests);

    batch1Results.forEach(r => {
        if (r.success && r.data) {
            if (r.data.hooks) allHooks.push(...r.data.hooks);
            if (r.data.insights) allInsights.push(...r.data.insights);
            if (r.data.techniques) allInsights.push(...r.data.techniques);
        }
    });
    totalSourcesSearched += batch1Urls.length;

    console.log(`[MINO] Batch 1 complete. Found ${allHooks.length} hooks so far.`);

    // WAVE 3: Second batch of extractions
    if (batch2Urls.length > 0) {
        console.log(`[MINO] Wave 3: Extracting from ${batch2Urls.length} URLs (batch 2)...`);

        const batch2Requests = batch2Urls.map(url => ({ url, goal: extractionGoal }));
        const batch2Results = await minoParallelWebRequests(batch2Requests);

        batch2Results.forEach(r => {
            if (r.success && r.data) {
                if (r.data.hooks) allHooks.push(...r.data.hooks);
                if (r.data.insights) allInsights.push(...r.data.insights);
                if (r.data.techniques) allInsights.push(...r.data.techniques);
            }
        });
        totalSourcesSearched += batch2Urls.length;

        console.log(`[MINO] Batch 2 complete. Total hooks: ${allHooks.length}`);
    }

    // WAVE 4: Specialized searches for swipe files and ad libraries
    console.log(`[MINO] Wave 4: Searching ad libraries and swipe files...`);

    const adLibrarySearches = [
        { url: 'https://www.facebook.com/ads/library/', goal: `Search for ${industry} ads and extract the top 20 ad headlines/hooks. Return as JSON: {"hooks": [...]}` },
        { url: `https://swipefile.com/?s=${encodeURIComponent(industry)}`, goal: 'Extract all ad headlines and hooks from this swipe file. Return as JSON: {"hooks": [...]}' },
        { url: `https://swiped.co/search/?q=${encodeURIComponent(industry)}`, goal: 'Extract all marketing hooks and headlines. Return as JSON: {"hooks": [...]}' },
        { url: 'https://www.adespresso.com/ads-examples/', goal: `Find ${industry} related ads and extract hooks. Return as JSON: {"hooks": [...]}` },
    ];

    const adLibraryResults = await minoParallelWebRequests(adLibrarySearches);
    adLibraryResults.forEach(r => {
        if (r.success && r.data?.hooks) {
            allHooks.push(...r.data.hooks);
        }
    });
    totalSourcesSearched += adLibrarySearches.length;

    // WAVE 5: Deep dive into copywriting resources
    console.log(`[MINO] Wave 5: Deep diving copywriting resources...`);

    const copywritingResources = [
        'https://copyblogger.com/magnetic-headlines/',
        'https://www.copyhackers.com/',
        'https://unbounce.com/landing-page-examples/',
        'https://www.wordstream.com/blog/ws/facebook-ad-examples',
        'https://blog.hubspot.com/marketing/best-facebook-ad-examples',
        'https://neilpatel.com/blog/headline-formulas/',
        'https://optinmonster.com/101-headline-formulas/',
        'https://sumo.com/stories/headline-formulas',
    ];

    const copyRequests = copywritingResources.map(url => ({
        url,
        goal: `Extract headline formulas, hooks, and ad copy examples relevant to ${industry}. Return as JSON: {"hooks": [...], "formulas": [...]}`
    }));

    const copyResults = await minoParallelWebRequests(copyRequests);
    copyResults.forEach(r => {
        if (r.success && r.data) {
            if (r.data.hooks) allHooks.push(...r.data.hooks);
            if (r.data.formulas) allInsights.push(...r.data.formulas);
        }
    });
    totalSourcesSearched += copywritingResources.length;

    // Deduplicate and clean results
    const uniqueHooks = [...new Set(allHooks)]
        .filter(h => h && h.length > 10 && h.length < 500)
        .slice(0, 500); // Keep top 500 hooks

    const uniqueInsights = [...new Set(allInsights)]
        .filter(i => i && i.length > 10)
        .slice(0, 100);

    console.log(`[MINO] MASSIVE RESEARCH COMPLETE:`);
    console.log(`[MINO]   - Sources searched: ${totalSourcesSearched}`);
    console.log(`[MINO]   - Unique hooks found: ${uniqueHooks.length}`);
    console.log(`[MINO]   - Insights gathered: ${uniqueInsights.length}`);

    return {
        hooks: uniqueHooks,
        insights: uniqueInsights,
        sourcesSearched: totalSourcesSearched
    };
}

