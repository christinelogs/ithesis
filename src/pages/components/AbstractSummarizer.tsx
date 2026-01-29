import React, { useState } from 'react'

interface AbstractSummarizerProps {
  abstract: string
  onSummaryGenerated?: (summary: string) => void
  maxSentences?: number
}

export default function AbstractSummarizer({ 
  abstract, 
  onSummaryGenerated,
  maxSentences = 3 
}: AbstractSummarizerProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [customMaxSentences, setCustomMaxSentences] = useState(maxSentences)

  const generateSummary = async () => {
    if (!abstract.trim()) {
      setError('Please provide an abstract to summarize')
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch('http://127.0.0.1:8000/api/ai/abstract-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          abstract: abstract.trim(),
          max_sentences: customMaxSentences
        })
      })

      if (!response.ok) {
        throw new Error('Failed to generate summary')
      }

      const result = await response.json()
      setSummary(result.summary)
      
      // Pass summary to parent component
      if (onSummaryGenerated) {
        onSummaryGenerated(result.summary)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const copyToClipboard = () => {
    if (summary) {
      navigator.clipboard.writeText(summary)
    }
  }

  return (
    <div className="bg-accent/20 border border-primary/20 rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-chocolate flex items-center">
          <svg className="w-5 h-5 mr-2 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Abstract Summarizer
        </h3>
        <div className="flex items-center space-x-2">
          <label className="text-sm text-chocolate/60">Max sentences:</label>
          <input
            type="number"
            min="1"
            max="10"
            value={customMaxSentences}
            onChange={(e) => setCustomMaxSentences(parseInt(e.target.value) || 3)}
            className="w-16 px-2 py-1 text-sm border border-primary/20 rounded bg-white/50 text-chocolate"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}

      <div className="space-y-4">
        {/* Original Abstract */}
        <div>
          <h4 className="font-medium text-chocolate mb-2">Original Abstract</h4>
          <div className="p-3 bg-white/50 rounded-lg border border-primary/10">
            <p className="text-sm text-chocolate leading-relaxed">
              {abstract || 'No abstract provided'}
            </p>
            {abstract && (
              <div className="mt-2 text-xs text-chocolate/60">
                {abstract.split(' ').length} words, {abstract.split('.').length} sentences
              </div>
            )}
          </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={generateSummary}
          disabled={isLoading || !abstract.trim()}
          className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed font-medium"
        >
          {isLoading ? 'Generating Summary...' : 'Generate AI Summary'}
        </button>

        {/* Generated Summary */}
        {summary && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-medium text-chocolate">AI-Generated Summary</h4>
              <button
                onClick={copyToClipboard}
                className="text-sm text-primary hover:text-primary-dark font-medium"
              >
                Copy to Clipboard
              </button>
            </div>
            <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
              <p className="text-sm text-chocolate leading-relaxed mb-3">
                {summary}
              </p>
              <div className="flex justify-between text-xs text-chocolate/60">
                <span>{summary.split(' ').length} words</span>
                <span>{summary.split('.').length} sentences</span>
              </div>
            </div>
          </div>
        )}

        {/* Instructions */}
        <div className="text-xs text-chocolate/60 bg-accent/20 p-3 rounded-lg border border-primary/10">
          <p className="font-medium mb-1 text-chocolate">How it works:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>AI analyzes your abstract to identify key concepts and themes</li>
            <li>Extracts the most important sentences based on content relevance</li>
            <li>Maintains the original meaning while reducing length</li>
            <li>Perfect for creating concise abstracts or executive summaries</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
