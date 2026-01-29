"""
Database optimization configuration for iThesis
"""
from django.conf import settings

# Database optimization settings
DB_OPTIMIZATION_CONFIG = {
    # Index optimization
    'INDEXES': {
        'thesis': [
            # Primary search fields
            ('title', 'text'),  # Full-text search
            ('keywords', 'text'),  # Full-text search
            ('abstract', 'text'),  # Full-text search
            ('status', 'btree'),  # Status filtering
            ('submitted_at', 'btree'),  # Date sorting
            ('department', 'btree'),  # Department filtering
            ('tracking_code', 'btree'),  # Unique lookups
            ('adviser', 'btree'),  # Adviser filtering
            ('submissionType', 'btree'),  # Submission type filtering
            
            # Composite indexes for common queries
            ('status', 'department'),  # Status + Department
            ('status', 'submitted_at'),  # Status + Date
            ('department', 'submitted_at'),  # Department + Date
            ('status', 'department', 'submitted_at'),  # Triple composite
            
            # Performance indexes
            ('view_count', 'btree'),  # Popular content
            ('download_count', 'btree'),  # Download tracking
        ],
        'author': [
            ('name', 'btree'),  # Author name lookups
            ('email', 'btree'),  # Email lookups
        ],
        'department': [
            ('code', 'btree'),  # Department code
            ('name', 'btree'),  # Department name
        ],
        'activity_log': [
            ('action', 'btree'),  # Action filtering
            ('timestamp', 'btree'),  # Time-based queries
            ('user', 'btree'),  # User activity
            ('action', 'timestamp'),  # Action + Time
        ],
        'access_code': [
            ('code', 'btree'),  # Code lookups
            ('status', 'btree'),  # Status filtering
            ('batch_id', 'btree'),  # Batch queries
            ('created_at', 'btree'),  # Creation time
        ],
        'generated_document': [
            ('doc_type', 'btree'),  # Document type
            ('created_at', 'btree'),  # Creation time
            ('thesis', 'btree'),  # Thesis relationship
        ],
    },
    
    # Query optimization settings
    'QUERY_OPTIMIZATION': {
        'select_related': [
            'department',
            'authors',
        ],
        'prefetch_related': [
            'authors',
            'generated_documents',
        ],
        'only_fields': [
            'id', 'title', 'status', 'submitted_at', 'department', 'tracking_code'
        ],
    },
    
    # Connection pooling
    'CONNECTION_POOL': {
        'max_connections': 20,
        'min_connections': 5,
        'connection_timeout': 30,
        'idle_timeout': 300,
    },
    
    # Query timeout settings
    'QUERY_TIMEOUTS': {
        'default': 30,  # seconds
        'search': 10,   # seconds
        'export': 60,   # seconds
        'admin': 120,   # seconds
    },
    
    # Cache settings for database queries
    'QUERY_CACHE': {
        'enabled': True,
        'ttl': 300,  # 5 minutes
        'max_size': 1000,
    },
}

# Database-specific optimization settings
DATABASE_OPTIMIZATIONS = {
    'postgresql': {
        'enable_full_text_search': True,
        'enable_gin_indexes': True,
        'enable_btree_indexes': True,
        'vacuum_settings': {
            'autovacuum': True,
            'vacuum_scale_factor': 0.1,
            'analyze_scale_factor': 0.05,
        },
        'connection_settings': {
            'shared_preload_libraries': 'pg_stat_statements',
            'track_activities': True,
            'track_counts': True,
        }
    },
    'sqlite': {
        'enable_wal_mode': True,
        'enable_foreign_keys': True,
        'journal_mode': 'WAL',
        'synchronous': 'NORMAL',
    }
}

# Performance monitoring settings
PERFORMANCE_MONITORING = {
    'slow_query_threshold': 1.0,  # seconds
    'log_slow_queries': True,
    'log_query_plans': True,
    'monitor_connection_pool': True,
    'track_query_stats': True,
}

def get_optimization_config():
    """Get database optimization configuration based on current database"""
    db_engine = settings.DATABASES['default']['ENGINE']
    
    if 'postgresql' in db_engine:
        return {**DB_OPTIMIZATION_CONFIG, **DATABASE_OPTIMIZATIONS['postgresql']}
    elif 'sqlite' in db_engine:
        return {**DB_OPTIMIZATION_CONFIG, **DATABASE_OPTIMIZATIONS['sqlite']}
    else:
        return DB_OPTIMIZATION_CONFIG
