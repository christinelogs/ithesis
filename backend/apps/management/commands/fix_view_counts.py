"""
Django management command to fix incorrect thesis view counts.
This recalculates view counts based on unique ThesisView records.

Usage:
    python manage.py fix_view_counts
    python manage.py fix_view_counts --dry-run  # Preview changes without saving
"""

from django.core.management.base import BaseCommand
from apps.models import Thesis, ThesisView


class Command(BaseCommand):
    help = 'Fix thesis view counts by recalculating from unique view records'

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
        correct_count = 0
        
        for thesis in all_theses:
            # Count unique views from ThesisView table
            correct_view_count = ThesisView.objects.filter(thesis=thesis).count()
            current_view_count = thesis.view_count
            
            if current_view_count != correct_view_count:
                self.stdout.write(
                    self.style.WARNING(
                        f'[FIX] Thesis {thesis.id} ({thesis.tracking_code}): '
                        f'{current_view_count} -> {correct_view_count} views'
                    )
                )
                
                if not dry_run:
                    thesis.view_count = correct_view_count
                    thesis.save(update_fields=['view_count'])
                
                fixed_count += 1
            else:
                correct_count += 1
        
        # Summary
        self.stdout.write('\n' + '=' * 60)
        self.stdout.write(self.style.SUCCESS(f'\nSummary:'))
        self.stdout.write(f'  Total theses: {total_count}')
        self.stdout.write(self.style.SUCCESS(f'  [OK] Fixed: {fixed_count}'))
        self.stdout.write(f'  [OK] Already correct: {correct_count}')
        
        if dry_run:
            self.stdout.write(self.style.WARNING('\nDRY RUN MODE - No changes were saved'))
            self.stdout.write('Run without --dry-run to apply fixes')
        else:
            self.stdout.write(self.style.SUCCESS('\n[SUCCESS] All view counts fixed!'))

