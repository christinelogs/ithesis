from django.core.management.base import BaseCommand
from apps.models import Thesis
from django.db import models
from django.utils import timezone

class Command(BaseCommand):
    help = 'Clears all thesis view counts and resets them to 0.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--confirm',
            action='store_true',
            help='Confirm to clear all thesis view counts. This action is irreversible.',
        )

    def handle(self, *args, **options):
        if not options['confirm']:
            self.stdout.write(
                self.style.ERROR('Confirmation required. Use --confirm to clear all thesis view counts.')
            )
            return

        # Count theses before clearing
        total_theses = Thesis.objects.count()
        theses_with_views = Thesis.objects.filter(view_count__gt=0).count()
        total_views = Thesis.objects.aggregate(total_views=models.Sum('view_count'))['total_views'] or 0

        self.stdout.write(
            self.style.WARNING(f'Found {total_theses} theses, {theses_with_views} with views, total views: {total_views}')
        )

        # Clear all view counts
        updated_count = Thesis.objects.update(view_count=0)
        
        self.stdout.write(
            self.style.SUCCESS(f'Successfully cleared view counts for {updated_count} theses.')
        )
        
        # Verify the clearing
        remaining_views = Thesis.objects.aggregate(total_views=models.Sum('view_count'))['total_views'] or 0
        self.stdout.write(
            self.style.SUCCESS(f'Verification: Total remaining views = {remaining_views}')
        )
