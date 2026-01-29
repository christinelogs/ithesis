from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone
import uuid

def generate_batch_id():
    return uuid.uuid4().hex[:8]

class Department(models.Model):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=10, unique=True)
    
    def __str__(self):
        return f"{self.code} - {self.name}"

class Author(models.Model):
    name = models.CharField(max_length=100)
    email = models.EmailField(blank=True, null=True)
    
    class Meta:
        ordering = ['name']
    
    def __str__(self):
        return self.name

class Thesis(models.Model):
    title = models.CharField(max_length=500)
    authors = models.ManyToManyField(Author, related_name='theses')
    department = models.ForeignKey(Department, on_delete=models.CASCADE)
    abstract = models.TextField()
    keywords = models.CharField(max_length=500)
    adviser = models.CharField(max_length=100, null=True, blank=True)
    submissionType = models.CharField(max_length=20, choices=[
        ('new', 'New'),
        ('resubmission', 'Resubmission')
    ], default='new')
    status = models.CharField(max_length=20, choices=[
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected')
    ], default='pending')
    tracking_code = models.CharField(max_length=50, unique=True)
    document_file = models.FileField(upload_to='theses/', null=True, blank=True)
    document_file_absolute_path = models.CharField(max_length=1000, null=True, blank=True, help_text='Absolute path to document file for permanent storage')
    executive_summary_file = models.FileField(upload_to='executive_summaries/', null=True, blank=True)
    executive_summary_absolute_path = models.CharField(max_length=1000, null=True, blank=True, help_text='Absolute path to executive summary for permanent storage')
    submitted_at = models.DateTimeField(auto_now_add=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    view_count = models.IntegerField(default=0)
    download_count = models.IntegerField(default=0)
    deleted_at = models.DateTimeField(null=True, blank=True, help_text='Timestamp when thesis was soft-deleted')
    deleted_by = models.ForeignKey('auth.User', on_delete=models.SET_NULL, null=True, blank=True, related_name='deleted_theses', help_text='User who deleted this thesis')
    
    class Meta:
        indexes = [
            # Primary indexes
            models.Index(fields=['status']),
            models.Index(fields=['submitted_at']),
            models.Index(fields=['department']),
            models.Index(fields=['tracking_code']),
            models.Index(fields=['title']),
            models.Index(fields=['keywords']),
            models.Index(fields=['adviser']),
            models.Index(fields=['submissionType']),
            models.Index(fields=['view_count']),
            models.Index(fields=['download_count']),
            models.Index(fields=['deleted_at']),
            
            # Composite indexes for common queries
            models.Index(fields=['status', 'department']),
            models.Index(fields=['status', 'submitted_at']),
            models.Index(fields=['department', 'submitted_at']),
            models.Index(fields=['status', 'department', 'submitted_at']),
            
            # Additional search indexes
            models.Index(fields=['title'], name='thesis_title_search'),
            models.Index(fields=['keywords'], name='thesis_keywords_search'),
            models.Index(fields=['abstract'], name='thesis_abstract_search'),
        ]
    
    def __str__(self):
        return self.title

def generated_document_upload_to(instance, filename):
    # theses/generated/{type}/{year}/{dept}/<tracking>_<filename>
    from datetime import datetime
    year = instance.thesis.submitted_at.year if instance.thesis and instance.thesis.submitted_at else datetime.now().year
    dept = instance.thesis.department.code if instance.thesis and instance.thesis.department else 'GEN'
    tracking = instance.thesis.tracking_code if instance.thesis else 'DOC'
    return f"theses/generated/{instance.doc_type}/{year}/{dept}/{tracking}_{filename}"

class GeneratedDocument(models.Model):
    DOC_TYPES = (
        ('certificate', 'Certificate'),
        ('form', 'Form'),
    )
    thesis = models.ForeignKey(Thesis, on_delete=models.CASCADE, related_name='generated_documents')
    doc_type = models.CharField(max_length=20, choices=DOC_TYPES)
    file = models.FileField(upload_to=generated_document_upload_to)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=['doc_type']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f"{self.get_doc_type_display()} for {self.thesis.tracking_code}"

class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=[
        ('admin', 'Admin'),
        ('librarian', 'Librarian'),
        ('student', 'Student')
    ], default='student')
    
    def __str__(self):
        return f"{self.user.username} ({self.role})"

class SystemNote(models.Model):
    title = models.CharField(max_length=200)
    content = models.TextField()
    category = models.CharField(max_length=50, choices=[
        ('error', 'Error'),
        ('security', 'Security'),
        ('performance', 'Performance'),
        ('system', 'System'),
        ('info', 'Information'),
    ], default='info')
    severity = models.CharField(max_length=20, choices=[
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('critical', 'Critical'),
    ], default='medium')
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    
    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['category']),
            models.Index(fields=['severity']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return f"{self.category.upper()}: {self.title}"

class ActivityLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    action = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    details = models.JSONField(default=dict)
    timestamp = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['action']),
            models.Index(fields=['timestamp']),
            models.Index(fields=['user']),
        ]
    
    def __str__(self):
        return f"{self.action} - {self.timestamp}"

class AccessCode(models.Model):
    code = models.CharField(max_length=20, unique=True)
    batch_id = models.CharField(max_length=50, default=generate_batch_id)
    status = models.CharField(max_length=10, choices=[
        ('unused', 'Unused'),
        ('used', 'Used'),
        ('revoked', 'Revoked')
    ], default='unused')
    used_at = models.DateTimeField(null=True, blank=True)
    used_by_name = models.CharField(max_length=100, blank=True, null=True)
    used_by_email = models.EmailField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='created_access_codes', null=True, blank=True)
    
    class Meta:
        ordering = ['-created_at']
        
    def __str__(self):
        return f"{self.code} ({self.status})"
    
    @classmethod
    def generate_batch(cls, count=10, created_by=None):
        """Generate a new batch of access codes"""
        batch_id = str(uuid.uuid4())[:8]
        codes = []
        
        for _ in range(count):
            # Generate a random 6-digit code
            code = f"THS-{batch_id[:4]}-{str(uuid.uuid4())[:6].upper()}"
            access_code = cls.objects.create(
                code=code,
                batch_id=batch_id,
                created_by=created_by
            )
            codes.append(access_code)
        
        return codes
    
    @classmethod
    def get_current_batch(cls):
        """Get the most recent batch of codes"""
        latest_batch = cls.objects.order_by('-created_at').values_list('batch_id', flat=True).first()
        if latest_batch:
            return cls.objects.filter(batch_id=latest_batch)
        return cls.objects.none()
    
    @classmethod
    def can_generate_new_batch(cls):
        """Check if all codes are used (capacity-based)"""
        all_codes = cls.objects.all()
        if not all_codes.exists():
            return True  # No codes exist, can generate
        
        # Check if there are any unused codes
        unused_count = all_codes.filter(status='unused').count()
        return unused_count == 0
    
    def mark_as_used(self, used_by_name=None, used_by_email=None):
        """Mark this code as used"""
        self.status = 'used'
        self.used_at = timezone.now()
        if used_by_name:
            self.used_by_name = used_by_name
        if used_by_email:
            self.used_by_email = used_by_email
        self.save()

class ThesisView(models.Model):
    """
    Track unique thesis views per user/session
    Ensures accurate view counting - one view per unique user per thesis
    """
    thesis = models.ForeignKey(Thesis, on_delete=models.CASCADE, related_name='unique_views')
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)  # For authenticated users
    guest_identifier = models.CharField(max_length=255, null=True, blank=True)  # For guest users (session/IP hash)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    viewed_at = models.DateTimeField(auto_now_add=True)
    # Analytics fields
    gender = models.CharField(max_length=10, choices=[('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')], null=True, blank=True)
    category = models.CharField(max_length=50, choices=[('Student', 'Student'), ('Faculty', 'Faculty'), ('Outside Researcher', 'Outside Researcher')], null=True, blank=True)
    course = models.CharField(max_length=200, blank=True, null=True)  # For students
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True)  # Department of viewer
    
    class Meta:
        indexes = [
            models.Index(fields=['thesis', 'user']),
            models.Index(fields=['thesis', 'guest_identifier']),
            models.Index(fields=['viewed_at']),
            models.Index(fields=['gender']),
            models.Index(fields=['category']),
            models.Index(fields=['course']),
            models.Index(fields=['department']),
            models.Index(fields=['viewed_at', 'gender']),
            models.Index(fields=['viewed_at', 'department']),
        ]
        # Unique constraint to prevent duplicate views
        unique_together = [
            ('thesis', 'user'),  # One view per authenticated user per thesis
            ('thesis', 'guest_identifier'),  # One view per guest per thesis
        ]
    
    def __str__(self):
        viewer = self.user.username if self.user else f"Guest {self.guest_identifier[:8]}"
        return f"{viewer} viewed {self.thesis.tracking_code}"

class GuestSessionInfo(models.Model):
    """Track guest session information for analytics"""
    session_id = models.CharField(max_length=255, unique=True, db_index=True)
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    gender = models.CharField(max_length=10, choices=[('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')], null=True, blank=True)
    category = models.CharField(max_length=50, choices=[('Student', 'Student'), ('Faculty', 'Faculty'), ('Outside Researcher', 'Outside Researcher')], null=True, blank=True)
    course = models.CharField(max_length=200, blank=True, null=True)  # For students
    email = models.EmailField(blank=True, null=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        indexes = [
            models.Index(fields=['session_id']),
            models.Index(fields=['gender']),
            models.Index(fields=['category']),
            models.Index(fields=['course']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return f"Session {self.session_id[:8]} - {self.first_name} {self.last_name}"

class CertificateRequest(models.Model):
    """Track certificate/form requests for analytics"""
    thesis = models.ForeignKey(Thesis, on_delete=models.CASCADE, related_name='certificate_requests')
    requestor_name = models.CharField(max_length=200)
    gender = models.CharField(max_length=10, choices=[('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')], null=True, blank=True)
    category = models.CharField(max_length=50, choices=[('Student', 'Student'), ('Faculty', 'Faculty'), ('Outside Researcher', 'Outside Researcher')], null=True, blank=True)
    course = models.CharField(max_length=200, blank=True, null=True)  # For students
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True)  # Department of requestor
    doc_type = models.CharField(max_length=20, choices=[('certificate', 'Certificate'), ('form', 'Form')], default='certificate')
    requested_at = models.DateTimeField(auto_now_add=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    delivered_on_time = models.BooleanField(null=True, blank=True)  # True if delivered within expected time
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    
    class Meta:
        indexes = [
            models.Index(fields=['thesis']),
            models.Index(fields=['requested_at']),
            models.Index(fields=['gender']),
            models.Index(fields=['category']),
            models.Index(fields=['department']),
            models.Index(fields=['doc_type']),
            models.Index(fields=['requested_at', 'department']),
            models.Index(fields=['requested_at', 'gender']),
        ]
    
    def __str__(self):
        return f"{self.get_doc_type_display()} request for {self.thesis.tracking_code} by {self.requestor_name}"

class ThesisReviewLog(models.Model):
    """Track thesis review process for timing analytics"""
    thesis = models.ForeignKey(Thesis, on_delete=models.CASCADE, related_name='review_logs')
    reviewer = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    review_started_at = models.DateTimeField(auto_now_add=True)
    review_ended_at = models.DateTimeField(null=True, blank=True)
    review_duration_seconds = models.IntegerField(null=True, blank=True)  # Calculated duration
    approved = models.BooleanField(null=True, blank=True)  # True if approved, False if rejected, None if pending
    delivered_on_time = models.BooleanField(null=True, blank=True)  # True if < 10 minutes, False if >= 10 minutes
    
    class Meta:
        indexes = [
            models.Index(fields=['thesis']),
            models.Index(fields=['review_started_at']),
            models.Index(fields=['review_ended_at']),
            models.Index(fields=['approved']),
            models.Index(fields=['delivered_on_time']),
            models.Index(fields=['review_started_at', 'approved']),
        ]
        ordering = ['-review_started_at']
    
    def __str__(self):
        status = 'Approved' if self.approved else 'Rejected' if self.approved is False else 'Pending'
        return f"Review of {self.thesis.tracking_code} - {status}"
    
    def calculate_delivery_status(self):
        """Calculate if review was delivered on time (< 10 minutes)"""
        if not self.review_ended_at or not self.review_started_at:
            return None
        
        duration = (self.review_ended_at - self.review_started_at).total_seconds()
        self.review_duration_seconds = int(duration)
        self.delivered_on_time = duration < 600  # 10 minutes = 600 seconds
        self.save(update_fields=['review_duration_seconds', 'delivered_on_time'])
        return self.delivered_on_time