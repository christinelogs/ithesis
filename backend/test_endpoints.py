"""
Quick test script to verify Analytics and Access Codes endpoints
Run this with: python manage.py shell < test_endpoints.py
"""
import django
import os
import sys

# Add the backend directory to the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ithesis_backend.settings')
django.setup()

from apps.models import AccessCode, ActivityLog, Thesis, Department
from django.db.models import Sum, Avg
from django.utils import timezone
from datetime import timedelta

print("\n" + "="*60)
print("  Testing Analytics and Access Codes Endpoints")
print("="*60 + "\n")

# Test 1: AccessCode Model
print("Test 1: AccessCode Model")
print("-" * 60)
try:
    access_codes_count = AccessCode.objects.count()
    print(f"✓ AccessCode table accessible")
    print(f"  Total access codes: {access_codes_count}")
    
    if access_codes_count > 0:
        sample = AccessCode.objects.first()
        print(f"  Sample code: {sample.code} ({sample.status})")
    else:
        print("  ⚠ No access codes found - this is OK if you haven't generated any yet")
except Exception as e:
    print(f"✗ ERROR accessing AccessCode: {str(e)}")
    print("  Solution: Run 'python manage.py migrate'")

# Test 2: Analytics Data
print("\nTest 2: Analytics Data")
print("-" * 60)
try:
    total_views = Thesis.objects.aggregate(total=Sum('view_count'))['total'] or 0
    total_theses = Thesis.objects.count()
    print(f"✓ Analytics queries working")
    print(f"  Total theses: {total_theses}")
    print(f"  Total views: {total_views}")
    
    if total_theses == 0:
        print("  ⚠ No theses found - analytics will be empty")
        print("     Solution: Add some theses or run the fix command")
except Exception as e:
    print(f"✗ ERROR querying analytics: {str(e)}")

# Test 3: Activity Log
print("\nTest 3: Activity Log")
print("-" * 60)
try:
    activity_count = ActivityLog.objects.count()
    recent_activity = ActivityLog.objects.order_by('-timestamp')[:5]
    print(f"✓ ActivityLog accessible")
    print(f"  Total activity logs: {activity_count}")
    print(f"  Recent activities: {len(recent_activity)}")
    
    if activity_count == 0:
        print("  ⚠ No activity logs found - this is OK for a new installation")
except Exception as e:
    print(f"✗ ERROR accessing ActivityLog: {str(e)}")

# Test 4: Simulate API Endpoint Queries
print("\nTest 4: Simulating API Queries")
print("-" * 60)

# Simulate access_codes_list endpoint
try:
    qs = AccessCode.objects.all().order_by('-created_at')[:10]
    items = []
    for ac in qs:
        items.append({
            'id': ac.id,
            'code': ac.code,
            'status': ac.status,
            'usedBy': ac.used_by_name or '',
            'date': ac.created_at.strftime('%Y-%m-%d') if ac.created_at else 'N/A'
        })
    print(f"✓ Access codes endpoint simulation successful")
    print(f"  Would return {len(items)} codes")
except Exception as e:
    print(f"✗ ERROR simulating access codes endpoint: {str(e)}")

# Simulate analytics_summary endpoint
try:
    total_views = Thesis.objects.aggregate(total=Sum('view_count'))['total'] or 0
    authenticated_users = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=False).values('user').distinct().count()
    guest_users = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=True).values('details__ip').distinct().count()
    unique_users = authenticated_users + guest_users
    avg_reads = Thesis.objects.aggregate(avg=Avg('download_count'))['avg'] or 0
    
    print(f"✓ Analytics summary endpoint simulation successful")
    print(f"  Total views: {total_views}")
    print(f"  Unique users: {unique_users}")
    print(f"  Avg reads: {round(avg_reads, 1)}")
except Exception as e:
    print(f"✗ ERROR simulating analytics summary: {str(e)}")

# Simulate analytics_recent_activity endpoint
try:
    recent_theses = Thesis.objects.order_by('-view_count')[:9]
    print(f"✓ Recent activity endpoint simulation successful")
    print(f"  Would return {len(recent_theses)} items")
except Exception as e:
    print(f"✗ ERROR simulating recent activity: {str(e)}")

# Summary
print("\n" + "="*60)
print("  Test Summary")
print("="*60)
print("\nIf all tests passed with ✓, the backend is working correctly.")
print("If you see ⚠ warnings, you may need to add sample data.")
print("If you see ✗ errors, check the error messages above.\n")

print("To create sample data, run:")
print("  python manage.py fix_analytics_and_codes --create-sample-data\n")

print("To check if migrations are needed:")
print("  python manage.py makemigrations")
print("  python manage.py migrate\n")

