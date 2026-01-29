from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.utils import timezone
from apps.models import Department, Thesis, UserProfile, SystemNote, ActivityLog
from datetime import datetime, timedelta
import random


class Command(BaseCommand):
    help = 'Populate database with sample data for testing'

    def handle(self, *args, **options):
        self.stdout.write('Creating sample data...')
        
        # Create departments
        departments_data = [
            {'name': 'College of Accountancy, Business, and Economics (CABE)', 'code': 'CABE'},
            {'name': 'College of Arts and Sciences (CAS)', 'code': 'CAS'},
            {'name': 'College of Informatics and Computing Sciences (CICS)', 'code': 'CICS'},
            {'name': 'College of Engineering Technology (CET)', 'code': 'CET'},
            {'name': 'College of Teacher Education (CTE)', 'code': 'CTE'},
        ]
        
        departments = []
        for dept_data in departments_data:
            dept, created = Department.objects.get_or_create(
                code=dept_data['code'],
                defaults={'name': dept_data['name']}
            )
            departments.append(dept)
            if created:
                self.stdout.write(f'Created department: {dept.name}')
        
        # Create users
        users_data = [
            {'username': 'admin', 'email': 'admin@university.edu', 'first_name': 'System', 'last_name': 'Administrator', 'role': 'admin'},
            {'username': 'librarian1', 'email': 'librarian1@university.edu', 'first_name': 'Maria', 'last_name': 'Santos', 'role': 'librarian'},
            {'username': 'librarian2', 'email': 'librarian2@university.edu', 'first_name': 'Juan', 'last_name': 'Cruz', 'role': 'librarian'},
            {'username': 'student1', 'email': 'student1@university.edu', 'first_name': 'Ana', 'last_name': 'Reyes', 'role': 'student'},
            {'username': 'student2', 'email': 'student2@university.edu', 'first_name': 'Carlos', 'last_name': 'Lopez', 'role': 'student'},
        ]
        
        users = []
        for user_data in users_data:
            user, created = User.objects.get_or_create(
                username=user_data['username'],
                defaults={
                    'email': user_data['email'],
                    'first_name': user_data['first_name'],
                    'last_name': user_data['last_name'],
                    'is_staff': user_data['role'] in ['admin', 'librarian'],
                    'is_superuser': user_data['role'] == 'admin'
                }
            )
            if created:
                user.set_password('password123')
                user.save()
                
                # Create user profile
                UserProfile.objects.create(
                    user=user,
                    role=user_data['role'],
                    department=random.choice(departments) if user_data['role'] == 'student' else None
                )
                self.stdout.write(f'Created user: {user.username}')
            users.append(user)
        
        # Create sample theses
        thesis_titles = [
            'Machine Learning Applications in Healthcare',
            'Blockchain Technology in Financial Services',
            'IoT-based Smart Agriculture System',
            'Cybersecurity in Cloud Computing',
            'Mobile App Development for Education',
            'Data Analytics for Business Intelligence',
            'Artificial Intelligence in Robotics',
            'Web Development for E-commerce',
            'Database Management Systems',
            'Network Security Protocols',
        ]
        
        advisers = ['Prof. Smith', 'Prof. Johnson', 'Prof. Williams', 'Prof. Brown', 'Prof. Davis']
        
        for i, title in enumerate(thesis_titles):
            # Create thesis with different statuses
            statuses = ['pending', 'approved', 'rejected']
            weights = [0.4, 0.5, 0.1]  # 40% pending, 50% approved, 10% rejected
            status = random.choices(statuses, weights=weights)[0]
            
            thesis = Thesis.objects.create(
                title=title,
                abstract=f"This thesis explores {title.lower()}. The research methodology includes comprehensive analysis and implementation of innovative solutions.",
                keywords=f"technology, innovation, {title.split()[0].lower()}",
                thesis_type=random.choice(['thesis', 'capstone', 'special_project']),
                author1_name=f"Student {i+1}",
                author1_email=f"student{i+1}@university.edu",
                author2_name=f"Co-author {i+1}" if random.choice([True, False]) else "",
                author2_email=f"coauthor{i+1}@university.edu" if random.choice([True, False]) else "",
                department=random.choice(departments),
                adviser_name=random.choice(advisers),
                year_submitted=random.randint(2020, 2024),
                status=status,
                tracking_code=f"THS-{2024}-{str(i+1).zfill(5)}",
                submitted_by=random.choice([u for u in users if u.userprofile.role == 'student']),
                submitted_at=timezone.now() - timedelta(days=random.randint(1, 30)),
                view_count=random.randint(0, 100),
                download_count=random.randint(0, 50)
            )
            
            if status == 'approved':
                thesis.approved_at = thesis.submitted_at + timedelta(days=random.randint(1, 7))
                thesis.reviewed_by = random.choice([u for u in users if u.userprofile.role == 'librarian'])
                thesis.save()
            
            self.stdout.write(f'Created thesis: {thesis.title}')
        
        # Create system notes
        notes_data = [
            {
                'title': 'System Maintenance Scheduled',
                'content': 'The system will undergo maintenance on Sunday from 2 AM to 4 AM. Please save your work.',
                'priority': 'medium'
            },
            {
                'title': 'New Feature Available',
                'content': 'The new thesis tracking feature is now available. Check the dashboard for updates.',
                'priority': 'low'
            },
            {
                'title': 'Important: Review Process Update',
                'content': 'Please note that the review process has been updated. All submissions must be reviewed within 5 business days.',
                'priority': 'high'
            }
        ]
        
        for note_data in notes_data:
            SystemNote.objects.create(
                title=note_data['title'],
                content=note_data['content'],
                priority=note_data['priority'],
                created_by=random.choice([u for u in users if u.userprofile.role in ['admin', 'librarian']]),
                created_at=timezone.now() - timedelta(days=random.randint(1, 10))
            )
            self.stdout.write(f'Created system note: {note_data["title"]}')
        
        # Create activity logs
        actions = ['thesis_submitted', 'thesis_approved', 'thesis_viewed', 'thesis_downloaded', 'user_login']
        theses = Thesis.objects.all()
        
        for _ in range(50):
            ActivityLog.objects.create(
                user=random.choice(users),
                action=random.choice(actions),
                thesis=random.choice(theses) if random.choice([True, False]) else None,
                created_at=timezone.now() - timedelta(days=random.randint(0, 30))
            )
        
        self.stdout.write(self.style.SUCCESS('Successfully populated database with sample data!'))
