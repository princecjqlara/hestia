import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col items-center justify-center px-4">
      <div className="text-center max-w-3xl mx-auto">
        <div className="w-20 h-20 mx-auto mb-8 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center pulse-glow">
          <span className="text-4xl">🔥</span>
        </div>

        <h1 className="text-5xl font-bold mb-6 bg-gradient-to-r from-white via-purple-200 to-pink-200 bg-clip-text text-transparent">
          Test Your Hooks with AI Personas
        </h1>

        <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
          Generate hundreds of realistic customer personas and see how they react to your marketing hooks.
          Get scores, reasoning, and suggestions to improve your messaging.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/business/new"
            className="px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 rounded-xl text-lg font-semibold transition-all shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 hover:scale-105"
          >
            🚀 Start Testing Hooks
          </Link>
          <Link
            href="/business/new?mode=ads"
            className="px-8 py-4 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 rounded-xl text-lg font-semibold transition-all shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-105"
          >
            📷 Test Static Ads
          </Link>
          <Link
            href="/business/new?mode=ideas"
            className="px-8 py-4 bg-gradient-to-r from-yellow-600 to-orange-600 hover:from-yellow-500 hover:to-orange-500 rounded-xl text-lg font-semibold transition-all shadow-lg shadow-yellow-500/25 hover:shadow-yellow-500/40 hover:scale-105"
          >
            💡 Test Ad Ideas
          </Link>
        </div>

        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gray-800/30 border border-gray-700/50 rounded-2xl p-6 text-left">
            <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center mb-4">
              <span className="text-2xl">👥</span>
            </div>
            <h3 className="text-lg font-semibold mb-2">AI Personas</h3>
            <p className="text-sm text-gray-400">
              Generate 100+ unique personas with detailed demographics, interests, and buying behaviors.
            </p>
          </div>

          <div className="bg-gray-800/30 border border-gray-700/50 rounded-2xl p-6 text-left">
            <div className="w-12 h-12 rounded-xl bg-pink-500/20 flex items-center justify-center mb-4">
              <span className="text-2xl">📊</span>
            </div>
            <h3 className="text-lg font-semibold mb-2">Precise Scoring</h3>
            <p className="text-sm text-gray-400">
              Each persona scores your hooks on a 0-10 scale with detailed reasoning and improvement suggestions.
            </p>
          </div>

          <div className="bg-gray-800/30 border border-gray-700/50 rounded-2xl p-6 text-left">
            <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center mb-4">
              <span className="text-2xl">💡</span>
            </div>
            <h3 className="text-lg font-semibold mb-2">Actionable Insights</h3>
            <p className="text-sm text-gray-400">
              Compare multiple hooks side-by-side and discover which messaging resonates best.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
