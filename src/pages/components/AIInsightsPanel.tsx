import { useState } from 'react'

interface AIInsights {
  word_count: number
  sentence_count: number
  avg_sentence_length: number
  complexity_ratio: number
  academic_score: number
  readability_level: string
  content_quality: string
}

interface AITagResult {
  tags: string[]
  entities: string[]
  categories: string[]
  confidence_scores: {
    tags: Record<string, number>
    entities: Record<string, number>
    categories: Record<string, number>
  }
  insights: AIInsights
  processing_time: number
}

interface AIInsightsPanelProps {
  title: string
  abstract: string
  keywords?: string
  onTagsGenerated?: (tags: string[]) => void
}

export default function AIInsightsPanel({ 
  title, 
  abstract, 
  keywords = '', 
  onTagsGenerated 
}: AIInsightsPanelProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [aiResult, setAiResult] = useState<AITagResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showDetails, setShowDetails] = useState(false)

  const analyzeContent = async () => {
    if (!title.trim() && !abstract.trim()) {
      setError('Please provide a title or abstract to analyze')
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      // Prefer async queue endpoint; fall back to direct
      const queueRes = await fetch('http://127.0.0.1:8000/api/nlp/enrich/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          abstract: abstract.trim(),
          keywords: keywords.trim()
        })
      })

      let result: any = null
      if (queueRes.status === 200) {
        const data = await queueRes.json()
        result = data?.result
      } else if (queueRes.status === 202) {
        const data = await queueRes.json()
        const jobId = data?.jobId
        const started = Date.now()
        while (Date.now() - started < 8000) {
          await new Promise((r) => setTimeout(r, 500))
          const st = await fetch(`http://127.0.0.1:8000/api/nlp/enrich/status/${jobId}`)
          if (st.ok) {
            const sdata = await st.json().catch(() => ({}))
            if (sdata?.status === 'done') {
              result = sdata.result
              break
            }
          }
        }
      }

      if (!result) {
        const response = await fetch('http://127.0.0.1:8000/api/nlp/enrich', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: title.trim(),
            abstract: abstract.trim(),
            keywords: keywords.trim()
          })
        })
        if (!response.ok) throw new Error('Failed to analyze content')
        result = await response.json()
      }
      setAiResult(result)
      
      // Pass generated tags to parent component
      if (onTagsGenerated && result.tags) {
        onTagsGenerated(result.tags)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const getConfidenceColor = (score: number) => {
    if (score >= 0.7) return 'text-green-600'
    if (score >= 0.4) return 'text-yellow-600'
    return 'text-red-600'
  }

  const getQualityColor = (quality: string) => {
    switch (quality.toLowerCase()) {
      case 'high': return 'text-green-600 bg-green-50'
      case 'medium': return 'text-yellow-600 bg-yellow-50'
      case 'basic': return 'text-red-600 bg-red-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  const getReadabilityColor = (level: string) => {
    switch (level.toLowerCase()) {
      case 'easy': return 'text-green-600'
      case 'moderate': return 'text-yellow-600'
      case 'advanced': return 'text-orange-600'
      case 'expert': return 'text-red-600'
      default: return 'text-gray-600'
    }
  }

  return (
    <div className="bg-accent/20 border border-primary/20 rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-chocolate flex items-center">
          <svg className="w-5 h-5 mr-2 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          AI Content Analysis
        </h3>
        <button
          onClick={analyzeContent}
          disabled={isLoading}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
        >
          {isLoading ? 'Analyzing...' : 'Analyze Content'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}

      {aiResult && (
        <div className="space-y-4">
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-3 bg-white/50 rounded-lg border border-primary/10">
              <div className="text-2xl font-bold text-chocolate">{aiResult.insights.word_count}</div>
              <div className="text-sm text-chocolate/60">Words</div>
            </div>
            <div className="text-center p-3 bg-white/50 rounded-lg border border-primary/10">
              <div className="text-2xl font-bold text-chocolate">{aiResult.insights.sentence_count}</div>
              <div className="text-sm text-chocolate/60">Sentences</div>
            </div>
            <div className="text-center p-3 bg-white/50 rounded-lg border border-primary/10">
              <div className={`text-2xl font-bold ${getReadabilityColor(aiResult.insights.readability_level)}`}>
                {aiResult.insights.readability_level}
              </div>
              <div className="text-sm text-chocolate/60">Readability</div>
            </div>
            <div className="text-center p-3 bg-white/50 rounded-lg border border-primary/10">
              <div className={`text-2xl font-bold px-2 py-1 rounded ${getQualityColor(aiResult.insights.content_quality)}`}>
                {aiResult.insights.content_quality}
              </div>
              <div className="text-sm text-chocolate/60">Quality</div>
            </div>
          </div>

          {/* Generated Tags */}
          {aiResult.tags.length > 0 && (
            <div>
              <h4 className="font-medium text-chocolate mb-2">Generated Tags</h4>
              <div className="flex flex-wrap gap-2">
                {aiResult.tags.map((tag, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-medium"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Categories */}
          {aiResult.categories.length > 0 && (
            <div>
              <h4 className="font-medium text-chocolate mb-2">Content Categories</h4>
              <div className="flex flex-wrap gap-2">
                {aiResult.categories.map((category, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-accent/40 text-chocolate rounded-full text-sm font-medium"
                  >
                    {category.replace('_', ' ').toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Entities */}
          {aiResult.entities.length > 0 && (
            <div>
              <h4 className="font-medium text-chocolate mb-2">Key Entities</h4>
              <div className="flex flex-wrap gap-2">
                {aiResult.entities.map((entity, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-primary/20 text-primary rounded-full text-sm font-medium"
                  >
                    {entity}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Toggle Details */}
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full text-left text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            {showDetails ? 'Hide' : 'Show'} Detailed Analysis
          </button>

          {/* Detailed Analysis */}
          {showDetails && (
            <div className="space-y-4 pt-4 border-t border-gray-200">
              {/* Confidence Scores */}
              <div>
                <h4 className="font-medium text-gray-900 mb-2">Confidence Scores</h4>
                <div className="space-y-2">
                  {Object.entries(aiResult.confidence_scores.tags).slice(0, 5).map(([tag, score]) => (
                    <div key={tag} className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">{tag}</span>
                      <span className={`text-sm font-medium ${getConfidenceColor(score)}`}>
                        {(score * 100).toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Processing Info */}
              <div className="text-xs text-gray-500">
                Processing time: {aiResult.processing_time.toFixed(3)}s
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
