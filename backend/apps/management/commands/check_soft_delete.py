"""
Management command to check if soft delete feature is enabled and optionally run migrations.
"""
from django.core.management.base import BaseCommand
from django.core.management import call_command
from django.db import connection
from apps.soft_delete_utils import has_deleted_fields


class Command(BaseCommand):
    help = 'Check if soft delete feature is enabled and optionally run migrations'

    def add_arguments(self, parser):
        parser.add_argument(
            '--auto-migrate',
            action='store_true',
            help='Automatically run migrations if soft delete is not enabled',
        )

    def handle(self, *args, **options):
        self.stdout.write('Checking soft delete feature status...')
        
        if has_deleted_fields():
            self.stdout.write(self.style.SUCCESS('✓ Soft delete feature is enabled'))
            return
        
        self.stdout.write(self.style.WARNING('⚠ Soft delete feature is not enabled'))
        self.stdout.write('The deleted_at and deleted_by fields are missing from the Thesis model.')
        
        if options['auto_migrate']:
            self.stdout.write('Running migrations...')
            try:
                call_command('migrate', 'apps', verbosity=0)
                self.stdout.write(self.style.SUCCESS('✓ Migrations completed'))
                
                # Check again
                if has_deleted_fields():
                    self.stdout.write(self.style.SUCCESS('✓ Soft delete feature is now enabled'))
                else:
                    self.stdout.write(self.style.ERROR('✗ Soft delete feature is still not enabled'))
                    self.stdout.write('Please check migration files and run: python manage.py migrate')
            except Exception as e:
                self.stdout.write(self.style.ERROR(f'✗ Error running migrations: {e}'))
        else:
            self.stdout.write('')
            self.stdout.write('To enable soft delete, run:')
            self.stdout.write(self.style.SUCCESS('  python manage.py migrate'))
            self.stdout.write('')
            self.stdout.write('Or use --auto-migrate flag:')
            self.stdout.write(self.style.SUCCESS('  python manage.py check_soft_delete --auto-migrate'))

