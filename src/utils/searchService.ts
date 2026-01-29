/**
 * Search service for Elasticsearch integration
 */

export interface SearchFilters {
  department?: string;
  status?: string;
  year_from?: number;
  year_to?: number;
}

export interface SearchResult {
  id: number;
  title: string;
  abstract: string;
  keywords: string;
  adviser: string;
  authors: Array<{
    name: string;
    email?: string;
    student_id?: string;
  }>;
  department: string;
  department_name: string;
  submission_year: number;
  submitted_at: string;
  status: string;
  tracking_code: string;
  score: number;
}

export interface SearchResponse {
  success: boolean;
  query: string;
  results: SearchResult[];
  pagination: {
    page: number;
    size: number;
    total: number;
    total_pages: number;
  };
  filters: SearchFilters;
  max_score: number;
}

export interface SearchSuggestionsResponse {
  suggestions: string[];
  query: string;
}

export interface SearchStatusResponse {
  available: boolean;
  service: string;
  url: string;
  index: string;
}

/**
 * Search service class for Elasticsearch integration
 */
class SearchService {
  private baseUrl = 'http://127.0.0.1:8000/api/search';

  /**
   * Perform advanced search using Elasticsearch
   */
  async search(
    query: string = '',
    filters: SearchFilters = {},
    page: number = 1,
    size: number = 10
  ): Promise<SearchResponse> {
    try {
      const params = new URLSearchParams({
        q: query,
        page: page.toString(),
        size: size.toString(),
        ...Object.fromEntries(
          Object.entries(filters).filter(([_, value]) => value !== undefined && value !== '')
        )
      });

      const response = await fetch(`${this.baseUrl}/?${params}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Search failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Search error:', error);
      throw error;
    }
  }

  /**
   * Get search suggestions for autocomplete
   */
  async getSuggestions(query: string, size: number = 5): Promise<SearchSuggestionsResponse> {
    try {
      const params = new URLSearchParams({
        q: query,
        size: size.toString(),
      });

      const response = await fetch(`${this.baseUrl}/suggestions/?${params}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Suggestions failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Suggestions error:', error);
      return { suggestions: [], query };
    }
  }

  /**
   * Check search service status
   */
  async getStatus(): Promise<SearchStatusResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/status/`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Status check failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Status check error:', error);
      return {
        available: false,
        service: 'Elasticsearch',
        url: 'http://localhost:9200',
        index: 'ithesis'
      };
    }
  }

  /**
   * Rebuild search index
   */
  async rebuildIndex(): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/rebuild-index/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Index rebuild failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Index rebuild error:', error);
      throw error;
    }
  }

  /**
   * Get search analytics
   */
  async getAnalytics(): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/analytics/`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Analytics failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Analytics error:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const searchService = new SearchService();
export default searchService;
