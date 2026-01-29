"""
Elasticsearch service for thesis search functionality
"""
import os
import logging
import warnings
from typing import List, Dict, Any, Optional
from elasticsearch import Elasticsearch
from django.conf import settings
from django.utils import timezone

# Suppress urllib3 and elasticsearch connection warnings
warnings.filterwarnings('ignore', message='.*InsecureRequestWarning.*')
warnings.filterwarnings('ignore', message='.*Connection.*')
logging.getLogger('elasticsearch').setLevel(logging.ERROR)
logging.getLogger('urllib3').setLevel(logging.ERROR)

logger = logging.getLogger(__name__)


class ElasticsearchService:
    """Service class for Elasticsearch operations"""
    
    def __init__(self):
        # Check if Elasticsearch is enabled
        self.es_enabled = os.environ.get('ES_ENABLED', 'true').lower() in ['true', '1', 'yes']
        # Prefer 127.0.0.1 to avoid possible IPv6/hosts resolution issues with 'localhost'
        self.es_url = os.environ.get('ES_URL', 'http://127.0.0.1:9200')
        self.index_name = os.environ.get('ES_INDEX', 'ithesis')
        self.client = None
        
        # Only attempt connection if enabled
        if self.es_enabled:
            self._connect()
        else:
            logger.info("Elasticsearch disabled by configuration")
    
    def _connect(self):
        """Connect to Elasticsearch"""
        try:
            # Use shorter timeouts for connection check
            # Set retry_on_timeout and reduce initial connection timeout
            self.client = Elasticsearch(
                [self.es_url],
                retry_on_timeout=False,
                request_timeout=5,
                max_retries=1,
                # Suppress urllib3 warnings
                verify_certs=False
            )
            # Quick ping test with short timeout
            if self.client.ping():
                logger.info(f"Elasticsearch connected at {self.es_url}")
            else:
                logger.info(f"Elasticsearch not available at {self.es_url} (search features disabled)")
                self.client = None
        except Exception as e:
            # Silently handle connection failures - ES is optional
            logger.info(f"Elasticsearch not available (search features disabled)")
            self.client = None
    
    def is_available(self) -> bool:
        """Check if Elasticsearch is available"""
        if not self.client:
            return False
        try:
            return self.client.ping()
        except:
            return False
    
    def create_index(self) -> tuple[bool, str | None]:
        """Create the thesis index with proper mapping"""
        if not self.is_available():
            logger.error("Elasticsearch not available")
            return (False, "Elasticsearch not available")
        
        mapping = {
            "mappings": {
                "properties": {
                    "id": {"type": "integer"},
                    "title": {
                        "type": "text",
                        "analyzer": "standard",
                        "fields": {
                            "keyword": {"type": "keyword"},
                            "suggest": {"type": "completion"}
                        }
                    },
                    "abstract": {
                        "type": "text",
                        "analyzer": "standard"
                    },
                    "keywords": {
                        "type": "text",
                        "analyzer": "standard"
                    },
                    "adviser": {
                        "type": "text",
                        "analyzer": "standard"
                    },
                    "authors": {
                        "type": "nested",
                        "properties": {
                            "name": {
                                "type": "text",
                                "analyzer": "standard",
                                "fields": {
                                    "keyword": {"type": "keyword"}
                                }
                            },
                            "email": {"type": "keyword"}
                        }
                    },
                    "department": {
                        "type": "keyword"
                    },
                    "department_name": {
                        "type": "text",
                        "analyzer": "standard"
                    },
                    "submission_year": {"type": "integer"},
                    "submitted_at": {"type": "date"},
                    "status": {"type": "keyword"},
                    "tracking_code": {"type": "keyword"},
                    "file_size": {"type": "integer"},
                    "file_type": {"type": "keyword"}
                }
            },
            "settings": {
                "number_of_shards": 1,
                "number_of_replicas": 0,
                "analysis": {
                    "analyzer": {
                        "thesis_analyzer": {
                            "type": "custom",
                            "tokenizer": "standard",
                            "filter": ["lowercase", "stop", "snowball"]
                        }
                    }
                }
            }
        }
        
        try:
            if self.client.indices.exists(index=self.index_name):
                logger.info(f"Index {self.index_name} already exists")
                return (True, None)
            
            # ES 9.x supports passing mappings/settings directly
            self.client.indices.create(
                index=self.index_name,
                mappings=mapping.get("mappings", {}),
                settings=mapping.get("settings", {})
            )
            logger.info(f"Created index {self.index_name}")
            return (True, None)
        except Exception as e:
            logger.error(f"Failed to create index: {e}")
            return (False, str(e))
    
    def index_thesis(self, thesis_data: Dict[str, Any]) -> bool:
        """Index a single thesis document"""
        if not self.is_available():
            return False
        
        try:
            # Prepare document for indexing
            doc = {
                "id": thesis_data["id"],
                "title": thesis_data.get("title", ""),
                "abstract": thesis_data.get("abstract", ""),
                "keywords": thesis_data.get("keywords", ""),
                "adviser": thesis_data.get("adviser", ""),
                "authors": thesis_data.get("authors", []),
                "department": thesis_data.get("department", ""),
                "department_name": thesis_data.get("department_name", ""),
                "submission_year": thesis_data.get("submission_year"),
                "submitted_at": thesis_data.get("submitted_at"),
                "status": thesis_data.get("status", ""),
                "tracking_code": thesis_data.get("tracking_code", ""),
                "file_size": thesis_data.get("file_size", 0),
                "file_type": thesis_data.get("file_type", "")
            }
            
            # ES Python client 9.x expects 'document' instead of 'body'
            self.client.index(index=self.index_name, id=thesis_data["id"], document=doc)
            logger.info(f"Indexed thesis {thesis_data['id']}")
            return True
        except Exception as e:
            logger.error(f"Failed to index thesis {thesis_data.get('id', 'unknown')}: {e}")
            return False
    
    def search_theses(self, query: str, filters: Dict[str, Any] = None, 
                     page: int = 1, page_size: int = 10) -> Dict[str, Any]:
        """Search theses with query and filters"""
        if not self.is_available():
            return {"results": [], "total": 0, "page": page, "error": "Elasticsearch not available"}
        
        try:
            # Build search query
            search_body = {
                "query": {
                    "bool": {
                        "must": [],
                        "filter": []
                    }
                },
                "from": (page - 1) * page_size,
                "size": page_size,
                "sort": [
                    {"submitted_at": {"order": "desc"}},
                    {"_score": {"order": "desc"}}
                ]
            }
            
            # Add text search
            if query and query.strip():
                search_body["query"]["bool"]["must"].append({
                    "multi_match": {
                        "query": query,
                        "fields": [
                            "title^3",
                            "abstract^2", 
                            "keywords^2",
                            "adviser^1.5",
                            "authors.name^2",
                            "department_name^1"
                        ],
                        "type": "best_fields",
                        "fuzziness": "AUTO"
                    }
                })
            else:
                search_body["query"]["bool"]["must"].append({"match_all": {}})
            
            # Add filters
            if filters:
                if filters.get("department"):
                    search_body["query"]["bool"]["filter"].append({
                        "term": {"department": filters["department"]}
                    })
                
                if filters.get("status"):
                    search_body["query"]["bool"]["filter"].append({
                        "term": {"status": filters["status"]}
                    })
                
                if filters.get("year_from"):
                    search_body["query"]["bool"]["filter"].append({
                        "range": {"submission_year": {"gte": filters["year_from"]}}
                    })
                
                if filters.get("year_to"):
                    search_body["query"]["bool"]["filter"].append({
                        "range": {"submission_year": {"lte": filters["year_to"]}}
                    })
            
            # Execute search
            response = self.client.search(index=self.index_name, body=search_body)
            
            # Process results
            results = []
            for hit in response["hits"]["hits"]:
                source = hit["_source"]
                results.append({
                    "id": source["id"],
                    "title": source.get("title", ""),
                    "abstract": source.get("abstract", ""),
                    "keywords": source.get("keywords", ""),
                    "adviser": source.get("adviser", ""),
                    "authors": source.get("authors", []),
                    "department": source.get("department", ""),
                    "department_name": source.get("department_name", ""),
                    "submission_year": source.get("submission_year"),
                    "submitted_at": source.get("submitted_at"),
                    "status": source.get("status", ""),
                    "tracking_code": source.get("tracking_code", ""),
                    "score": hit["_score"]
                })
            
            return {
                "results": results,
                "total": response["hits"]["total"]["value"],
                "page": page,
                "page_size": page_size,
                "max_score": response["hits"]["max_score"]
            }
            
        except Exception as e:
            logger.error(f"Search failed: {e}")
            return {"results": [], "total": 0, "page": page, "error": str(e)}
    
    def get_suggestions(self, query: str, size: int = 5) -> List[str]:
        """Get search suggestions based on query"""
        if not self.is_available() or not query or len(query) < 2:
            return []
        
        try:
            # Use completion suggester for autocomplete
            search_body = {
                "suggest": {
                    "thesis_suggest": {
                        "prefix": query,
                        "completion": {
                            "field": "title.suggest",
                            "size": size
                        }
                    }
                }
            }
            
            response = self.client.search(index=self.index_name, body=search_body)
            
            suggestions = []
            if "suggest" in response and "thesis_suggest" in response["suggest"]:
                for option in response["suggest"]["thesis_suggest"][0]["options"]:
                    suggestions.append(option["text"])
            
            return suggestions
            
        except Exception as e:
            logger.error(f"Failed to get suggestions: {e}")
            return []
    
    def rebuild_index(self) -> tuple[bool, str | None]:
        """Rebuild the entire index from database"""
        if not self.is_available():
            return (False, "Elasticsearch not available")
        
        try:
            from apps.models import Thesis
            
            # Delete existing index
            if self.client.indices.exists(index=self.index_name):
                self.client.indices.delete(index=self.index_name)
            
            # Recreate index
            ok, err = self.create_index()
            if not ok:
                return (False, err or "Failed to create index")
            
            # Index all theses
            theses = Thesis.objects.all().select_related('department').prefetch_related('authors')
            indexed_count = 0
            
            for thesis in theses:
                thesis_data = {
                    "id": thesis.id,
                    "title": thesis.title,
                    "abstract": thesis.abstract or "",
                    "keywords": thesis.keywords or "",
                    "adviser": thesis.adviser or "",
                    "authors": [
                        {
                            "name": author.name,
                            "email": author.email or ""
                        }
                        for author in thesis.authors.all()
                    ],
                    "department": thesis.department.code if thesis.department else "",
                    "department_name": thesis.department.name if thesis.department else "",
                    "submission_year": thesis.submitted_at.year if thesis.submitted_at else None,
                    # Exclude submitted_at if None to avoid ES mapping errors
                    "submitted_at": thesis.submitted_at.isoformat() if thesis.submitted_at else None,
                    "status": thesis.status,
                    "tracking_code": thesis.tracking_code or "",
                    "file_size": thesis.document_file.size if thesis.document_file else 0,
                    "file_type": "pdf"
                }
                
                # Remove None fields
                if thesis_data.get("submitted_at") is None:
                    thesis_data.pop("submitted_at", None)
                if thesis_data.get("submission_year") is None:
                    thesis_data.pop("submission_year", None)
                if self.index_thesis(thesis_data):
                    indexed_count += 1
            
            logger.info(f"Rebuilt index with {indexed_count} theses")
            return (True, None)
            
        except Exception as e:
            logger.error(f"Failed to rebuild index: {e}")
            return (False, str(e))
    
    def delete_thesis(self, thesis_id: int) -> bool:
        """Delete a thesis from the index"""
        if not self.is_available():
            return False
        
        try:
            self.client.delete(index=self.index_name, id=thesis_id)
            logger.info(f"Deleted thesis {thesis_id} from index")
            return True
        except Exception as e:
            logger.error(f"Failed to delete thesis {thesis_id}: {e}")
            return False


# Global instance
es_service = ElasticsearchService()
