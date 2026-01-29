"""
Django management command to verify and maintain thesis files
Usage: python manage.py verify_files [--fix] [--backup-all]
"""

from django.core.management.base import BaseCommand
from apps.file_management import FileIntegrityManager
from apps.models import Thesis
from django.conf import settings
import os


class Command(BaseCommand):
    help = 'Verify thesis file integrity and optionally fix issues'

    def add_arguments(self, parser):
        parser.add_argument(
            '--fix',
            action='store_true',
            help='Attempt to fix missing file references',
        )
        parser.add_argument(
            '--backup-all',
            action='store_true',
            help='Create backups of all thesis files',
        )
        parser.add_argument(
            '--cleanup-orphans',
            action='store_true',
            help='List orphaned files (files not in database)',
        )

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('=' * 70))
        self.stdout.write(self.style.SUCCESS('  iThesis File Integrity Verification'))
        self.stdout.write(self.style.SUCCESS('=' * 70))
        self.stdout.write('')

        # Ensure directory structure
        self.stdout.write('📁 Ensuring directory structure...')
        created = FileIntegrityManager.ensure_directory_structure()
        if created:
            for dir_name in created:
                self.stdout.write(self.style.SUCCESS(f'  ✅ Created: {dir_name}'))
        else:
            self.stdout.write('  ✅ All directories exist')
        self.stdout.write('')

        # Verify all thesis files
        self.stdout.write('🔍 Verifying thesis files...')
        stats = FileIntegrityManager.verify_thesis_files()
        
        self.stdout.write('')
        self.stdout.write(self.style.SUCCESS(f'Total theses: {stats["total"]}'))
        self.stdout.write(self.style.SUCCESS(f'✅ Verified: {stats["verified"]}'))
        
        if stats['missing'] > 0:
            self.stdout.write(self.style.WARNING(f'❌ Missing: {stats["missing"]}'))
        
        if stats['empty'] > 0:
            self.stdout.write(self.style.WARNING(f'⚠️  Empty files: {stats["empty"]}'))
        
        self.stdout.write('')

        # Show errors
        if stats['errors']:
            self.stdout.write(self.style.WARNING('⚠️  Issues found:'))
            for error in stats['errors']:
                self.stdout.write(f"  - Thesis {error['thesis_id']} ({error.get('tracking_code', 'N/A')}): {error['issue']}")
                if 'path' in error:
                    self.stdout.write(f"    Path: {error['path']}")
                if 'stored_path' in error:
                    self.stdout.write(f"    Stored: {error['stored_path']}")
            self.stdout.write('')

        # Fix option
        if options['fix'] and stats['errors']:
            self.stdout.write(self.style.WARNING('🔧 Attempting to fix issues...'))
            fixed = 0
            
            for error in stats['errors']:
                if error['issue'] == 'File not found':
                    thesis_id = error['thesis_id']
                    try:
                        thesis = Thesis.objects.get(id=thesis_id)
                        
                        # Try to find the file by searching
                        filename = os.path.basename(str(thesis.document_file))
                        theses_root = os.path.join(settings.MEDIA_ROOT, 'theses')
                        
                        for root, dirs, files in os.walk(theses_root):
                            if filename in files:
                                found_path = os.path.join(root, filename)
                                relative_path = os.path.relpath(found_path, settings.MEDIA_ROOT)
                                
                                # Update thesis with correct path
                                thesis.document_file = relative_path
                                thesis.save(update_fields=['document_file'])
                                
                                self.stdout.write(self.style.SUCCESS(f'  ✅ Fixed thesis {thesis_id}: {relative_path}'))
                                fixed += 1
                                break
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f'  ❌ Failed to fix thesis {thesis_id}: {str(e)}'))
            
            self.stdout.write('')
            self.stdout.write(self.style.SUCCESS(f'Fixed {fixed} out of {len(stats["errors"])} issues'))
            self.stdout.write('')

        # Backup all option
        if options['backup_all']:
            self.stdout.write(self.style.SUCCESS('💾 Creating backups of all thesis files...'))
            backup_count = 0
            
            for thesis in Thesis.objects.all():
                try:
                    exists, path, size = FileIntegrityManager.verify_file_exists(thesis.document_file)
                    if exists:
                        backup_path = FileIntegrityManager.create_backup(path, thesis.id)
                        if backup_path:
                            backup_count += 1
                            if backup_count % 10 == 0:  # Show progress every 10 files
                                self.stdout.write(f'  Backed up {backup_count} files...')
                except Exception as e:
                    self.stdout.write(self.style.WARNING(f'  ⚠️  Could not backup thesis {thesis.id}: {str(e)}'))
            
            self.stdout.write('')
            self.stdout.write(self.style.SUCCESS(f'✅ Created {backup_count} backups'))
            self.stdout.write('')

        # Cleanup orphans option
        if options['cleanup_orphans']:
            self.stdout.write(self.style.WARNING('🗑️  Scanning for orphaned files...'))
            orphaned = FileIntegrityManager.cleanup_orphaned_files()
            
            if orphaned:
                self.stdout.write(self.style.WARNING(f'Found {len(orphaned)} orphaned files:'))
                for orphan in orphaned[:20]:  # Show first 20
                    size = os.path.getsize(orphan)
                    self.stdout.write(f'  - {orphan} ({size} bytes)')
                
                if len(orphaned) > 20:
                    self.stdout.write(f'  ... and {len(orphaned) - 20} more')
                
                self.stdout.write('')
                self.stdout.write(self.style.WARNING('Note: Review these files before deleting'))
            else:
                self.stdout.write(self.style.SUCCESS('  ✅ No orphaned files found'))
            
            self.stdout.write('')

        # Summary
        self.stdout.write(self.style.SUCCESS('=' * 70))
        self.stdout.write(self.style.SUCCESS('  Verification Complete'))
        self.stdout.write(self.style.SUCCESS('=' * 70))
        self.stdout.write('')
        self.stdout.write('💡 Tips:')
        self.stdout.write('  - Run with --fix to attempt automatic repairs')
        self.stdout.write('  - Run with --backup-all to create backups of all files')
        self.stdout.write('  - Run with --cleanup-orphans to find unused files')
        self.stdout.write('  - Run regularly to ensure file integrity')
        self.stdout.write('')

