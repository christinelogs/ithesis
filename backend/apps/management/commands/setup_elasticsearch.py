"""
Management command to set up Elasticsearch index
"""
from django.core.management.base import BaseCommand
from django_elasticsearch_dsl.management.commands.search_index import Command as SearchIndexCommand
from apps.search import ElasticsearchService
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Set up Elasticsearch index for theses'

    def add_arguments(self, parser):
        parser.add_argument(
            '--rebuild',
            action='store_true',
            help='Rebuild the entire index',
        )
        parser.add_argument(
            '--populate',
            action='store_true',
            help='Populate the index with existing data',
        )

    def handle(self, *args, **options):
        try:
            es_service = ElasticsearchService()
            
            if options['rebuild']:
                self.stdout.write('Rebuilding Elasticsearch index...')
                success = es_service.rebuild_index()
                if success:
                    self.stdout.write(
                        self.style.SUCCESS('Successfully rebuilt Elasticsearch index')
                    )
                else:
                    self.stdout.write(
                        self.style.ERROR('Failed to rebuild Elasticsearch index')
                    )
                    return
            
            if options['populate']:
                self.stdout.write('Populating Elasticsearch index...')
                from apps.models import Thesis
                theses = Thesis.objects.select_related('department').prefetch_related('authors')
                es_service.bulk_index_theses(theses)
                self.stdout.write(
                    self.style.SUCCESS(f'Successfully indexed {theses.count()} theses')
                )
            
            # Create index if it doesn't exist
            if not options['rebuild'] and not options['populate']:
                self.stdout.write('Creating Elasticsearch index...')
                from django_elasticsearch_dsl.management.commands.search_index import Command as SearchIndexCommand
                search_cmd = SearchIndexCommand()
                search_cmd.handle('--create')
                self.stdout.write(
                    self.style.SUCCESS('Successfully created Elasticsearch index')
                )
                
        except Exception as e:
            logger.error(f"Elasticsearch setup error: {str(e)}")
            self.stdout.write(
                self.style.ERROR(f'Elasticsearch setup failed: {str(e)}')
            )
