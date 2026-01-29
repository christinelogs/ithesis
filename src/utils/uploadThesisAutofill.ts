import { enhancedFetch } from './enhancedFetch'
import { buildApiUrl } from './api'

export const ABSTRACT_MAX_WORDS = 300

export type ThesisAutofillFields = {
  authors: string
  authors_list?: string[]
  title: string
  abstract: string
  adviser: string
  department_code: string
}

/**
 * Normalize extracted PDF text for user-facing fields (especially abstract).
 *
 * Handles common PDF extraction artifacts:
 * - Hard-wrapped lines
 * - Random extra spaces
 * - Missing spaces after punctuation (".Next" -> ". Next")
 * - Hyphenated line breaks ("inter-" + "national" -> "international")
 *
 * Note: This cannot reliably recover word boundaries if the extractor removed *all* spaces.
 * The backend extractor should provide reasonable spacing; this is a UI safety net.
 */
export function normalizeExtractedAbstract(text: string): string {
  if (typeof text !== 'string') return ''
  const t = text.replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  const lines = t
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())

  const paragraphs: string[] = []
  let current: string[] = []

  const flush = () => {
    if (!current.length) return
    paragraphs.push(current.join(' ').trim())
    current = []
  }

  for (const line of lines) {
    if (!line) {
      flush()
      continue
    }
    if (!current.length) {
      current.push(line)
      continue
    }

    const prev = current[current.length - 1] || ''
    if (prev.endsWith('-') && /^[a-z]/.test(line)) {
      current[current.length - 1] = prev.slice(0, -1) + line
    } else {
      current.push(line)
    }
  }
  flush()

  const normalized = paragraphs
    .map((p) =>
      p
        .replace(/\s+([,.;:!?])/g, '$1') // space before punctuation
        .replace(/([(\[{])\s+/g, '$1') // space after opening bracket
        .replace(/([.!?])([A-Za-z])/g, '$1 $2') // missing space after sentence punctuation
        .replace(/([,;:])([A-Za-z])/g, '$1 $2') // missing space after comma/semicolon/colon
        .replace(/[ \t]+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n')

  return normalized.trim()
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter((w) => w.length > 0).length
}

export function limitWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter((w) => w.length > 0)
  if (words.length <= maxWords) return text
  return words.slice(0, maxWords).join(' ')
}

export function splitAuthorsIfCommaSeparated(rawAuthors: string): string[] {
  const cleaned = rawAuthors.trim()
  if (!cleaned) return []
  if (!cleaned.includes(',')) return [cleaned]
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean)
  return parts.length ? parts : [cleaned]
}

export async function extractThesisFieldsFromPdf(file: File): Promise<ThesisAutofillFields> {
  const form = new FormData()
  form.append('pdf', file)

  const res = await enhancedFetch(buildApiUrl('/theses/extract-fields'), {
    method: 'POST',
    body: form,
  })

  const data = await res.json().catch(() => ({} as any))
  if (!res.ok) {
    const msg = data?.message || data?.error || 'Failed to extract fields from PDF'
    throw new Error(msg)
  }

  return {
    authors: typeof data?.authors === 'string' ? data.authors : '',
    authors_list: Array.isArray(data?.authors_list) ? data.authors_list.filter((x: any) => typeof x === 'string') : undefined,
    title: typeof data?.title === 'string' ? data.title : '',
    abstract: typeof data?.abstract === 'string' ? normalizeExtractedAbstract(data.abstract) : '',
    adviser: typeof data?.adviser === 'string' ? data.adviser : '',
    department_code: typeof data?.department_code === 'string' ? data.department_code : '',
  }
}


