import React, { useState, useEffect, useRef } from 'react'

interface SimilarThesis {
  id: number
  title: string
  authors: string[]
  department: string
  year?: number
  view_count: number
}

interface RecommendationResult {
  similar_theses: SimilarThesis[]
  similarity_scores: number[]
  recommendation_reasons: string[]
}

interface RecommendationPanelProps {
  thesisId: number
  title: string
  abstract: string
  keywords?: string
  onThesisClick?: (thesisId: number) => void
}

export default function RecommendationPanel({ 
  thesisId, 
  title, 
  abstract, 
  keywords = '', 
  onThesisClick 
}: RecommendationPanelProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [recommendations, setRecommendations] = useState<RecommendationResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const abortRef = useRef<AbortController | null>(null)

  const loadRecommendations = async () => {
    if (isLoading) return
    setIsLoading(true)
    setError(null)

    try {
      // Cancel any in-flight request before starting a new one
      if (abortRef.current) {
        try { abortRef.current.abort() } catch {}
      }
      const controller = new AbortController()
      abortRef.current = controller

      const response = await fetch(
        `http://127.0.0.1:8000/api/ai/similar-theses/${thesisId}?limit=10`,
        { signal: controller.signal }
      )
      
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Please wait a moment before requesting recommendations again.')
        }
        if (response.status === 503) {
          throw new Error('Service is busy. Please try again shortly.')
        }
        throw new Error('Failed to load recommendations')
      }

      const result = await response.json()
      setRecommendations(result)
    } catch (err) {
      if ((err as any)?.name === 'AbortError') {
        // Ignore aborted requests
      } else {
        setError(err instanceof Error ? err.message : 'An error occurred')
      }
    } finally {
      setIsLoading(false)
      abortRef.current = null
    }
  }

  useEffect(() => {
    if (thesisId) {
      loadRecommendations()
    }
  }, [thesisId])

  const getSimilarityColor = (score: number) => {
    if (score >= 0.7) return 'text-green-600 bg-green-50'
    if (score >= 0.5) return 'text-yellow-600 bg-yellow-50'
    if (score >= 0.3) return 'text-orange-600 bg-orange-50'
    return 'text-red-600 bg-red-50'
  }

  const getSimilarityLabel = (score: number) => {
    if (score >= 0.7) return 'Very Similar'
    if (score >= 0.5) return 'Similar'
    if (score >= 0.3) return 'Somewhat Similar'
    return 'Loosely Related'
  }

  const displayedTheses = showAll 
    ? recommendations?.similar_theses || []
    : (recommendations?.similar_theses || []).slice(0, 3)

  // Auto-load recommendations when component mounts
  // Abort in-flight request on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) {
        try { abortRef.current.abort() } catch {}
      }
    }
  }, [])

  if (!recommendations && !isLoading) {
    return (
      <div className="bg-accent/20 border border-primary/20 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-chocolate flex items-center">
            <svg className="w-5 h-5 mr-2 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Similar Theses
          </h3>
          <button
            onClick={loadRecommendations}
            disabled={isLoading}
            className="px-3 py-1 text-sm text-primary hover:text-primary-dark disabled:opacity-50 font-medium"
          >
            {isLoading ? 'Loading...' : 'Load Recommendations'}
          </button>
        </div>
        <div className="text-center py-8 text-chocolate/60">
          <svg className="w-12 h-12 mx-auto mb-4 text-chocolate/30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          <p className="text-chocolate/60">Click to load AI-powered recommendations</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-accent/20 border border-primary/20 rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-chocolate flex items-center">
          <svg className="w-5 h-5 mr-2 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          Similar Theses
        </h3>
        <button
          onClick={loadRecommendations}
          disabled={isLoading}
          className="px-3 py-1 text-sm text-primary hover:text-primary-dark disabled:opacity-50 font-medium"
        >
          {isLoading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="h-4 bg-accent/40 rounded w-3/4 mb-2"></div>
              <div className="h-3 bg-accent/40 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      )}

      {recommendations && (
        <>
          {displayedTheses.length === 0 ? (
            <div className="text-center py-8 text-chocolate/60">
              <svg className="w-12 h-12 mx-auto mb-4 text-chocolate/30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-chocolate/60">No similar theses found</p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayedTheses.map((thesis, index) => {
                const similarityScore = recommendations.similarity_scores[index] || 0
                const reason = recommendations.recommendation_reasons[index] || 'Related content'
                
                return (
                  <div
                    key={thesis.id}
                    className="p-4 border border-primary/20 rounded-lg hover:border-primary hover:shadow-soft transition-all cursor-pointer bg-white/50"
                    onClick={() => onThesisClick?.(thesis.id)}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-medium text-chocolate text-sm leading-tight line-clamp-2">
                        {thesis.title}
                      </h4>
                      <span className={`ml-2 px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${getSimilarityColor(similarityScore)}`}>
                        {getSimilarityLabel(similarityScore)}
                      </span>
                    </div>
                    
                    <div className="flex items-center text-xs text-chocolate/60 mb-2">
                      <span className="mr-3">
                        {thesis.authors.length > 0 ? thesis.authors.join(', ') : 'Unknown Author'}
                      </span>
                      <span className="mr-3">{thesis.department}</span>
                      {thesis.year && <span className="mr-3">{thesis.year}</span>}
                      <span>{thesis.view_count} views</span>
                    </div>
                    
                    <p className="text-xs text-chocolate/70 italic">{reason}</p>
                  </div>
                )
              })}

              {recommendations.similar_theses.length > 3 && (
                <button
                  onClick={() => setShowAll(!showAll)}
                  className="w-full text-center text-sm text-primary hover:text-primary-dark font-medium py-2"
                >
                  {showAll ? 'Show Less' : `Show All ${recommendations.similar_theses.length} Recommendations`}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
