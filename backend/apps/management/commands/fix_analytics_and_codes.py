"""
Management command to fix Analytics and Access Codes issues
"""
from django.core.management.base import BaseCommand
from apps.models import AccessCode, ActivityLog, Thesis, Department
from django.utils import timezone
from datetime import timedelta
import random
import string


class Command(BaseCommand):
    help = 'Fix Analytics and Access Codes database issues'

    def add_arguments(self, parser):
        parser.add_argument(
            '--create-sample-data',
            action='store_true',
            help='Create sample data for testing',
        )

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('\n=== Fixing Analytics and Access Codes ===\n'))

        # Check if tables exist by trying to query them
        try:
            access_codes_count = AccessCode.objects.count()
            self.stdout.write(f'✓ AccessCode table exists ({access_codes_count} records)')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ AccessCode table error: {str(e)}'))
            self.stdout.write(self.style.WARNING('  Run: python manage.py migrate'))
            return

        try:
            activity_logs_count = ActivityLog.objects.count()
            self.stdout.write(f'✓ ActivityLog table exists ({activity_logs_count} records)')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ ActivityLog table error: {str(e)}'))
            return

        try:
            theses_count = Thesis.objects.count()
            self.stdout.write(f'✓ Thesis table exists ({theses_count} records)')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ Thesis table error: {str(e)}'))
            return

        # Create sample data if requested
        if options['create_sample_data']:
            self.stdout.write('\n--- Creating Sample Data ---')
            
            # Create sample access codes if none exist
            if access_codes_count == 0:
                self.stdout.write('Creating 5 sample access codes...')
                for i in range(5):
                    code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=8))
                    AccessCode.objects.create(
                        code=code,
                        status='unused'
                    )
                self.stdout.write(self.style.SUCCESS('  ✓ Created 5 sample access codes'))
            
            # Create sample activity logs if very few exist
            if activity_logs_count < 10:
                self.stdout.write('Creating sample activity logs...')
                
                # Get or create a sample department
                dept, _ = Department.objects.get_or_create(
                    code='CICS',
                    defaults={'name': 'College of Information and Computing Sciences'}
                )
                
                # Create sample theses if needed
                if theses_count < 5:
                    self.stdout.write('  Creating sample theses...')
                    for i in range(5):
                        Thesis.objects.create(
                            title=f'Sample Thesis {i+1}: Research Study',
                            abstract='This is a sample thesis for testing purposes.',
                            keywords='sample, testing, research',
                            adviser='Dr. Sample Adviser',
                            department=dept,
                            submission_year=timezone.now().year,
                            submitted_at=timezone.now() - timedelta(days=random.randint(1, 180)),
                            status='approved',
                            view_count=random.randint(10, 100),
                            download_count=random.randint(5, 50)
                        )
                    self.stdout.write(self.style.SUCCESS('  ✓ Created 5 sample theses'))
                
                # Create sample activity logs
                theses = list(Thesis.objects.all()[:5])
                if theses:
                    for i in range(20):
                        thesis = random.choice(theses)
                        ActivityLog.objects.create(
                            action='thesis_viewed',
                            details={
                                'thesis_id': thesis.id,
                                'thesis_title': thesis.title,
                                'ip': f'192.168.1.{random.randint(1, 255)}',
                                'userAgent': 'Mozilla/5.0 (Test Browser)'
                            },
                            timestamp=timezone.now() - timedelta(hours=random.randint(1, 720))
                        )
                    self.stdout.write(self.style.SUCCESS('  ✓ Created 20 sample activity logs'))

        # Verify endpoints can be called
        self.stdout.write('\n--- Verifying Data Access ---')
        
        try:
            # Test access codes query
            codes = AccessCode.objects.all()[:5]
            self.stdout.write(f'✓ Can query AccessCode ({len(codes)} sample records)')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ Error querying AccessCode: {str(e)}'))
        
        try:
            # Test analytics query
            from django.db.models import Sum
            total_views = Thesis.objects.aggregate(total=Sum('view_count'))['total'] or 0
            self.stdout.write(f'✓ Can query analytics (Total views: {total_views})')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ Error querying analytics: {str(e)}'))
        
        try:
            # Test recent activity query
            recent = Thesis.objects.order_by('-view_count')[:5]
            self.stdout.write(f'✓ Can query recent activity ({len(recent)} records)')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'✗ Error querying recent activity: {str(e)}'))
        
        self.stdout.write(self.style.SUCCESS('\n=== Fix Complete ===\n'))
        self.stdout.write('If you still have issues:')
        self.stdout.write('1. Check Django server logs for errors')
        self.stdout.write('2. Check browser console for API errors')
        self.stdout.write('3. Verify you are logged in as a librarian')
        self.stdout.write('4. Run: python manage.py migrate')
        self.stdout.write('')

