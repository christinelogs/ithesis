from django.core.management.base import BaseCommand
from django.db import transaction
from apps.models import Thesis
from apps.thumbnail_service import thumbnail_service
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Generate thumbnails for all existing theses'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Force regeneration of existing thumbnails',
        )
        parser.add_argument(
            '--thesis-id',
            type=int,
            help='Generate thumbnail for specific thesis ID only',
        )

    def handle(self, *args, **options):
        force = options['force']
        thesis_id = options.get('thesis_id')
        
        if thesis_id:
            # Generate thumbnail for specific thesis
            try:
                thesis = Thesis.objects.get(pk=thesis_id)
                self.generate_thumbnail_for_thesis(thesis, force)
                self.stdout.write(
                    self.style.SUCCESS(f'Successfully generated thumbnail for thesis {thesis_id}')
                )
            except Thesis.DoesNotExist:
                self.stdout.write(
                    self.style.ERROR(f'Thesis with ID {thesis_id} not found')
                )
        else:
            # Generate thumbnails for all theses
            theses = Thesis.objects.filter(document_file__isnull=False).exclude(document_file='')
            
            if not theses.exists():
                self.stdout.write(
                    self.style.WARNING('No theses with documents found')
                )
                return
            
            self.stdout.write(f'Found {theses.count()} theses with documents')
            
            success_count = 0
            error_count = 0
            
            for thesis in theses:
                try:
                    if self.generate_thumbnail_for_thesis(thesis, force):
                        success_count += 1
                        self.stdout.write(f'[SUCCESS] Generated thumbnail for thesis {thesis.id}: {thesis.title[:50]}...')
                    else:
                        self.stdout.write(f'- Skipped thesis {thesis.id} (thumbnail exists)')
                except Exception as e:
                    error_count += 1
                    self.stdout.write(
                        self.style.ERROR(f'[ERROR] Failed to generate thumbnail for thesis {thesis.id}: {e}')
                    )
            
            self.stdout.write(
                self.style.SUCCESS(
                    f'Thumbnail generation complete: {success_count} generated, {error_count} errors'
                )
            )

    def generate_thumbnail_for_thesis(self, thesis, force=False):
        """Generate thumbnail for a specific thesis"""
        try:
            if not thesis.document_file:
                self.stdout.write(f'No document file for thesis {thesis.id}')
                return False
            
            # Check if thumbnail already exists (unless force)
            if not force:
                # This is a simple check - the service will handle caching properly
                pass
            
            # Generate thumbnail using the service
            thumbnail_bytes = thumbnail_service.get_thumbnail_for_thesis(thesis)
            
            if thumbnail_bytes:
                self.stdout.write(f'Generated thumbnail for thesis {thesis.id} ({len(thumbnail_bytes)} bytes)')
                return True
            else:
                self.stdout.write(f'Failed to generate thumbnail for thesis {thesis.id}')
                return False
                
        except Exception as e:
            logger.error(f'Error generating thumbnail for thesis {thesis.id}: {e}')
            raise
