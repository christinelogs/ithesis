from django.core.management.base import BaseCommand
from apps.models import ActivityLog


class Command(BaseCommand):
    help = 'Clear all activity logs from the database'

    def add_arguments(self, parser):
        parser.add_argument(
            '--confirm',
            action='store_true',
            help='Confirm that you want to clear all logs',
        )

    def handle(self, *args, **options):
        if not options['confirm']:
            self.stdout.write(
                self.style.WARNING('This will delete ALL activity logs. Use --confirm to proceed.')
            )
            return

        # Count logs before deletion
        total_logs = ActivityLog.objects.count()
        
        if total_logs == 0:
            self.stdout.write(
                self.style.SUCCESS('No activity logs found to clear.')
            )
            return

        # Clear all activity logs
        ActivityLog.objects.all().delete()
        
        self.stdout.write(
            self.style.SUCCESS(f'Successfully cleared {total_logs} activity logs.')
        )
