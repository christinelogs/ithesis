"""
Django management command to fix thesis file paths by populating absolute paths.
This ensures all thesis files have permanent, reliable absolute paths stored.

Usage:
    python manage.py fix_thesis_paths
    python manage.py fix_thesis_paths --dry-run  # Preview changes without saving
"""

from django.core.management.base import BaseCommand
from django.conf import settings
from apps.models import Thesis
import os


class Command(BaseCommand):
    help = 'Fix thesis file paths by populating absolute path fields'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be fixed without making changes',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        
        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN MODE - No changes will be saved'))
        
        # Get all theses
        all_theses = Thesis.objects.all()
        total_count = all_theses.count()
        
        self.stdout.write(f'\nFound {total_count} theses to check\n')
        
        fixed_count = 0
        missing_count = 0
        already_ok_count = 0
        
        for thesis in all_theses:
            # Check document file
            needs_fix = False
            file_found = False
            absolute_path = None
            
            if thesis.document_file:
                # If absolute path not set or file doesn't exist there
                if not thesis.document_file_absolute_path or not os.path.exists(thesis.document_file_absolute_path):
                    needs_fix = True
                    
                    # Try to find the file
                    tried_paths = []
                    
                    # Strategy 1: Django's file.path
                    if hasattr(thesis.document_file, 'path') and thesis.document_file.path:
                        candidate = os.path.abspath(thesis.document_file.path)
                        tried_paths.append(candidate)
                        if os.path.exists(candidate):
                            absolute_path = candidate
                            file_found = True
                    
                    # Strategy 2: MEDIA_ROOT + stored path
                    if not file_found:
                        candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                        tried_paths.append(candidate)
                        if os.path.exists(candidate):
                            absolute_path = candidate
                            file_found = True
                    
                    # Strategy 3: Search by filename
                    if not file_found:
                        filename = os.path.basename(str(thesis.document_file))
                        theses_root = os.path.join(settings.MEDIA_ROOT, 'theses')
                        for root, dirs, files in os.walk(theses_root):
                            if filename in files:
                                candidate = os.path.join(root, filename)
                                if os.path.isfile(candidate):
                                    absolute_path = candidate
                                    file_found = True
                                    break
                    
                    if file_found:
                        self.stdout.write(
                            self.style.SUCCESS(f'[OK] Found file for thesis {thesis.id} ({thesis.tracking_code})')
                        )
                        self.stdout.write(f'   Path: {absolute_path}')
                        
                        if not dry_run:
                            thesis.document_file_absolute_path = absolute_path
                            thesis.save(update_fields=['document_file_absolute_path'])
                        
                        fixed_count += 1
                    else:
                        self.stdout.write(
                            self.style.ERROR(f'[ERROR] File NOT FOUND for thesis {thesis.id} ({thesis.tracking_code})')
                        )
                        self.stdout.write(f'   Tried paths:')
                        for path in tried_paths:
                            self.stdout.write(f'     - {path}')
                        missing_count += 1
                else:
                    already_ok_count += 1
            
            # Check executive summary file
            if thesis.executive_summary_file:
                if not thesis.executive_summary_absolute_path or not os.path.exists(thesis.executive_summary_absolute_path):
                    summary_found = False
                    summary_absolute_path = None
                    
                    # Try to find executive summary
                    if hasattr(thesis.executive_summary_file, 'path') and thesis.executive_summary_file.path:
                        candidate = os.path.abspath(thesis.executive_summary_file.path)
                        if os.path.exists(candidate):
                            summary_absolute_path = candidate
                            summary_found = True
                    
                    if not summary_found:
                        candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file)))
                        if os.path.exists(candidate):
                            summary_absolute_path = candidate
                            summary_found = True
                    
                    if summary_found and not dry_run:
                        thesis.executive_summary_absolute_path = summary_absolute_path
                        thesis.save(update_fields=['executive_summary_absolute_path'])
                        self.stdout.write(f'   [OK] Fixed executive summary path')
        
        # Summary
        self.stdout.write('\n' + '=' * 60)
        self.stdout.write(self.style.SUCCESS(f'\nSummary:'))
        self.stdout.write(f'  Total theses: {total_count}')
        self.stdout.write(self.style.SUCCESS(f'  [OK] Fixed: {fixed_count}'))
        self.stdout.write(f'  [OK] Already OK: {already_ok_count}')
        self.stdout.write(self.style.ERROR(f'  [ERROR] Missing files: {missing_count}'))
        
        if dry_run:
            self.stdout.write(self.style.WARNING('\nDRY RUN MODE - No changes were saved'))
            self.stdout.write('Run without --dry-run to apply fixes')
        else:
            self.stdout.write(self.style.SUCCESS('\n[SUCCESS] All fixes applied!'))
        
        if missing_count > 0:
            self.stdout.write(
                self.style.ERROR(f'\n[WARNING] {missing_count} theses have missing files that need attention!')
            )

