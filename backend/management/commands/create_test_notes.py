from django.core.management.base import BaseCommand
from apps.models import SystemNote
from django.contrib.auth.models import User
from django.utils import timezone
from datetime import timedelta
import random

class Command(BaseCommand):
    help = 'Create test system notes for pagination testing'

    def add_arguments(self, parser):
        parser.add_argument(
            '--count',
            type=int,
            default=15,
            help='Number of test notes to create (default: 15)'
        )

    def handle(self, *args, **options):
        count = options['count']
        
        # Get or create a test user
        user, created = User.objects.get_or_create(
            username='system',
            defaults={
                'email': 'system@ithesis.edu.ph',
                'first_name': 'System',
                'last_name': 'Administrator'
            }
        )
        
        categories = ['error', 'security', 'performance', 'system', 'info']
        severities = ['low', 'medium', 'high', 'critical']
        
        # Sample note templates
        note_templates = [
            ("System Error: Database Connection", "Database connection timeout occurred during peak hours"),
            ("Security Alert: Failed Login Attempts", "Multiple failed login attempts detected from IP address"),
            ("Performance Warning: High Memory Usage", "Memory usage exceeded 85% threshold"),
            ("System Maintenance: Scheduled Update", "System will be updated during maintenance window"),
            ("Information: New Feature Available", "New thesis submission feature has been deployed"),
            ("Error: File Upload Failed", "Thesis file upload failed due to size limit"),
            ("Security: Suspicious Activity", "Unusual access pattern detected in admin panel"),
            ("Performance: Slow Query Detected", "Database query taking longer than expected"),
            ("System: Backup Completed", "Daily backup process completed successfully"),
            ("Info: User Registration", "New librarian account created"),
            ("Error: Email Service Down", "Email notification service temporarily unavailable"),
            ("Security: Password Reset", "Multiple password reset requests from same user"),
            ("Performance: Cache Miss", "High cache miss rate detected"),
            ("System: Log Rotation", "System logs rotated and archived"),
            ("Info: API Rate Limit", "API rate limit approaching threshold")
        ]
        
        # Clear existing test notes
        SystemNote.objects.filter(created_by=user).delete()
        
        # Create test notes
        for i in range(count):
            template = note_templates[i % len(note_templates)]
            category = random.choice(categories)
            severity = random.choice(severities)
            
            # Create notes with different timestamps
            created_at = timezone.now() - timedelta(
                days=random.randint(0, 30),
                hours=random.randint(0, 23),
                minutes=random.randint(0, 59)
            )
            
            SystemNote.objects.create(
                title=f"{template[0]} #{i+1}",
                content=f"{template[1]} - Test note {i+1}",
                category=category,
                severity=severity,
                created_by=user,
                created_at=created_at
            )
        
        self.stdout.write(
            self.style.SUCCESS(f'Successfully created {count} test system notes')
        )
