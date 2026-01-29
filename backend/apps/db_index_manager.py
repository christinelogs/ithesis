"""
Database index management for iThesis optimization
"""
from django.db import connection, transaction
from django.core.management.base import BaseCommand
from .db_optimization_config import get_optimization_config
import logging

logger = logging.getLogger(__name__)

class DatabaseIndexManager:
    """Manage database indexes for optimization"""
    
    def __init__(self):
        self.config = get_optimization_config()
        self.connection = connection
    
    def create_indexes(self):
        """Create all optimized indexes"""
        created_indexes = []
        
        with self.connection.cursor() as cursor:
            # Create indexes for each model
            for model_name, indexes in self.config['INDEXES'].items():
                for index_spec in indexes:
                    try:
                        index_name = self._create_index(cursor, model_name, index_spec)
                        if index_name:
                            created_indexes.append(index_name)
                            logger.info(f"Created index: {index_name}")
                    except Exception as e:
                        logger.error(f"Failed to create index for {model_name}: {e}")
        
        return created_indexes
    
    def _create_index(self, cursor, model_name, index_spec):
        """Create a single index"""
        if isinstance(index_spec, tuple):
            fields, index_type = index_spec
        else:
            fields = index_spec
            index_type = 'btree'
        
        # Convert model name to table name
        table_name = self._get_table_name(model_name)
        
        # Create index name
        if isinstance(fields, tuple):
            field_names = '_'.join(fields)
        else:
            field_names = fields
        
        index_name = f"idx_{table_name}_{field_names}_{index_type}"
        
        # Create the index SQL
        if index_type == 'text' and 'postgresql' in self.connection.vendor:
            # Full-text search index for PostgreSQL
            sql = f"""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS {index_name}
            ON {table_name} USING gin(to_tsvector('english', {fields}))
            """
        elif index_type == 'btree':
            # Standard B-tree index
            if isinstance(fields, tuple):
                field_list = ', '.join(fields)
            else:
                field_list = fields
            
            sql = f"""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS {index_name}
            ON {table_name} ({field_list})
            """
        else:
            # Default to B-tree
            field_list = fields if isinstance(fields, str) else ', '.join(fields)
            sql = f"""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS {index_name}
            ON {table_name} ({field_list})
            """
        
        try:
            cursor.execute(sql)
            return index_name
        except Exception as e:
            logger.error(f"Failed to create index {index_name}: {e}")
            return None
    
    def _get_table_name(self, model_name):
        """Convert model name to database table name"""
        model_mapping = {
            'thesis': 'apps_thesis',
            'author': 'apps_author',
            'department': 'apps_department',
            'activity_log': 'apps_activitylog',
            'access_code': 'apps_accesscode',
            'generated_document': 'apps_generateddocument',
            'user_profile': 'apps_userprofile',
            'system_note': 'apps_systemnote',
        }
        return model_mapping.get(model_name, f"apps_{model_name}")
    
    def analyze_tables(self):
        """Analyze tables for query optimization"""
        with self.connection.cursor() as cursor:
            tables = [
                'apps_thesis',
                'apps_author', 
                'apps_department',
                'apps_activitylog',
                'apps_accesscode',
                'apps_generateddocument',
            ]
            
            for table in tables:
                try:
                    cursor.execute(f"ANALYZE {table}")
                    logger.info(f"Analyzed table: {table}")
                except Exception as e:
                    logger.error(f"Failed to analyze table {table}: {e}")
    
    def get_index_usage_stats(self):
        """Get index usage statistics"""
        if 'postgresql' not in self.connection.vendor:
            return {}
        
        with self.connection.cursor() as cursor:
            cursor.execute("""
                SELECT 
                    schemaname,
                    relname as tablename,
                    indexrelname as indexname,
                    idx_scan,
                    idx_tup_read,
                    idx_tup_fetch
                FROM pg_stat_user_indexes 
                WHERE schemaname = 'public'
                ORDER BY idx_scan DESC
            """)
            
            return cursor.fetchall()
    
    def get_slow_queries(self):
        """Get slow query statistics (PostgreSQL only)"""
        if 'postgresql' not in self.connection.vendor:
            return []
        
        with self.connection.cursor() as cursor:
            cursor.execute("""
                SELECT 
                    query,
                    calls,
                    total_time,
                    mean_time,
                    rows
                FROM pg_stat_statements 
                WHERE mean_time > 1.0
                ORDER BY mean_time DESC
                LIMIT 20
            """)
            
            return cursor.fetchall()
    
    def optimize_queries(self):
        """Optimize database queries"""
        optimizations = []
        
        # Enable query optimization settings
        with self.connection.cursor() as cursor:
            if 'postgresql' in self.connection.vendor:
                # PostgreSQL optimizations
                cursor.execute("SET enable_seqscan = off")
                cursor.execute("SET enable_hashjoin = on")
                cursor.execute("SET enable_mergejoin = on")
                cursor.execute("SET work_mem = '256MB'")
                optimizations.append("PostgreSQL query optimization enabled")
            
            elif 'sqlite' in self.connection.vendor:
                # SQLite optimizations
                cursor.execute("PRAGMA journal_mode = WAL")
                cursor.execute("PRAGMA synchronous = NORMAL")
                cursor.execute("PRAGMA cache_size = 10000")
                cursor.execute("PRAGMA temp_store = MEMORY")
                optimizations.append("SQLite optimization enabled")
        
        return optimizations

class DatabaseOptimizationCommand(BaseCommand):
    """Django management command for database optimization"""
    
    help = 'Optimize database indexes and queries'
    
    def add_arguments(self, parser):
        parser.add_argument(
            '--create-indexes',
            action='store_true',
            help='Create database indexes',
        )
        parser.add_argument(
            '--analyze',
            action='store_true',
            help='Analyze tables for optimization',
        )
        parser.add_argument(
            '--optimize',
            action='store_true',
            help='Optimize database settings',
        )
        parser.add_argument(
            '--stats',
            action='store_true',
            help='Show database statistics',
        )
    
    def handle(self, *args, **options):
        manager = DatabaseIndexManager()
        
        if options['create_indexes']:
            self.stdout.write('Creating database indexes...')
            indexes = manager.create_indexes()
            self.stdout.write(f'Created {len(indexes)} indexes')
        
        if options['analyze']:
            self.stdout.write('Analyzing tables...')
            manager.analyze_tables()
            self.stdout.write('Table analysis complete')
        
        if options['optimize']:
            self.stdout.write('Optimizing database settings...')
            optimizations = manager.optimize_queries()
            for opt in optimizations:
                self.stdout.write(f'  {opt}')
        
        if options['stats']:
            self.stdout.write('Database Statistics:')
            stats = manager.get_index_usage_stats()
            for stat in stats[:10]:  # Show top 10
                self.stdout.write(f'  {stat}')
        
        if not any(options.values()):
            self.stdout.write('Use --help to see available options')
