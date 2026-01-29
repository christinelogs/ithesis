"""
Local file storage service for thesis documents
"""
import os
import shutil
from django.conf import settings
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
import logging
from datetime import datetime
import mimetypes
import uuid

logger = logging.getLogger(__name__)


class LocalFileStorageService:
    """Service class for local file storage operations"""
    
    def __init__(self):
        # Create thesis storage directory
        self.thesis_storage_path = os.path.join(settings.MEDIA_ROOT, 'theses')
        self.ensure_directory_exists(self.thesis_storage_path)
        
        # Create subdirectories for organization
        self.subdirs = {
            'submitted': os.path.join(self.thesis_storage_path, 'submitted'),
            'approved': os.path.join(self.thesis_storage_path, 'approved'),
            'rejected': os.path.join(self.thesis_storage_path, 'rejected'),
            'archived': os.path.join(self.thesis_storage_path, 'archived')
        }
        
        # Create all subdirectories
        for subdir in self.subdirs.values():
            self.ensure_directory_exists(subdir)
        
        logger.info(f"Local file storage initialized at: {self.thesis_storage_path}")
    
    def ensure_directory_exists(self, directory_path):
        """Ensure directory exists, create if it doesn't"""
        if not os.path.exists(directory_path):
            os.makedirs(directory_path, exist_ok=True)
            logger.info(f"Created directory: {directory_path}")
    
    def get_thesis_file_path(self, thesis, filename=None):
        """Generate organized file path for thesis document"""
        # Get status-based subdirectory
        status = thesis.status.lower()
        if status == 'approved':
            subdir = 'approved'
        elif status == 'rejected':
            subdir = 'rejected'
        elif status == 'archived':
            subdir = 'archived'
        else:
            subdir = 'submitted'
        
        # Create year-based subdirectory
        year = thesis.submitted_at.year if thesis.submitted_at else datetime.now().year
        year_dir = os.path.join(self.subdirs[subdir], str(year))
        self.ensure_directory_exists(year_dir)
        
        # Create department-based subdirectory
        dept_code = thesis.department.code if thesis.department else 'UNKNOWN'
        dept_dir = os.path.join(year_dir, dept_code)
        self.ensure_directory_exists(dept_dir)
        
        # Generate filename if not provided
        if not filename:
            # Use tracking code and original extension
            original_name = thesis.document_file.name if hasattr(thesis, 'document_file') and thesis.document_file else 'document.pdf'
            file_ext = os.path.splitext(original_name)[1] or '.pdf'
            filename = f"{thesis.tracking_code}{file_ext}"
        
        # Return full path
        return os.path.join(dept_dir, filename)
    
    def upload_file(self, file_obj, thesis):
        """Upload thesis file to organized local storage"""
        try:
            # Generate organized file path
            file_path = self.get_thesis_file_path(thesis)
            
            # Ensure directory exists
            os.makedirs(os.path.dirname(file_path), exist_ok=True)
            
            # Save file
            with open(file_path, 'wb') as destination:
                for chunk in file_obj.chunks():
                    destination.write(chunk)
            
            # Return relative path for database storage
            relative_path = os.path.relpath(file_path, settings.MEDIA_ROOT)
            logger.info(f"File uploaded to: {relative_path}")
            return relative_path
            
        except Exception as e:
            logger.error(f"File upload failed: {e}")
            raise
    
    def download_file(self, file_path):
        """Download file from local storage"""
        try:
            full_path = os.path.join(settings.MEDIA_ROOT, file_path)
            
            if os.path.exists(full_path):
                with open(full_path, 'rb') as f:
                    return f.read()
            else:
                raise FileNotFoundError(f"File not found: {file_path}")
                
        except Exception as e:
            logger.error(f"File download failed: {e}")
            raise
    
    def delete_file(self, file_path):
        """Delete file from local storage"""
        try:
            full_path = os.path.join(settings.MEDIA_ROOT, file_path)
            
            if os.path.exists(full_path):
                os.remove(full_path)
                logger.info(f"File deleted: {file_path}")
                return True
            else:
                logger.warning(f"File not found for deletion: {file_path}")
                return False
                
        except Exception as e:
            logger.error(f"File deletion failed: {e}")
            return False
    
    def get_file_url(self, file_path):
        """Get URL for file access"""
        try:
            if file_path.startswith('/'):
                return file_path
            else:
                return f"/media/{file_path}"
        except Exception as e:
            logger.error(f"URL generation failed: {e}")
            return None
    
    def get_file_info(self, file_path):
        """Get file metadata"""
        try:
            full_path = os.path.join(settings.MEDIA_ROOT, file_path)
            
            if os.path.exists(full_path):
                stat = os.stat(full_path)
                return {
                    'size': stat.st_size,
                    'content_type': mimetypes.guess_type(full_path)[0] or 'application/pdf',
                    'last_modified': datetime.fromtimestamp(stat.st_mtime),
                    'created': datetime.fromtimestamp(stat.st_ctime)
                }
            else:
                return None
                
        except Exception as e:
            logger.error(f"File info retrieval failed: {e}")
            return None
    
    def move_file(self, old_path, new_path):
        """Move file to new location"""
        try:
            old_full_path = os.path.join(settings.MEDIA_ROOT, old_path)
            new_full_path = os.path.join(settings.MEDIA_ROOT, new_path)
            
            # Ensure destination directory exists
            os.makedirs(os.path.dirname(new_full_path), exist_ok=True)
            
            # Move file
            shutil.move(old_full_path, new_full_path)
            
            # Return new relative path
            return os.path.relpath(new_full_path, settings.MEDIA_ROOT)
            
        except Exception as e:
            logger.error(f"File move failed: {e}")
            return None
    
    def copy_file(self, source_path, dest_path):
        """Copy file to new location"""
        try:
            source_full_path = os.path.join(settings.MEDIA_ROOT, source_path)
            dest_full_path = os.path.join(settings.MEDIA_ROOT, dest_path)
            
            # Ensure destination directory exists
            os.makedirs(os.path.dirname(dest_full_path), exist_ok=True)
            
            # Copy file
            shutil.copy2(source_full_path, dest_full_path)
            
            # Return new relative path
            return os.path.relpath(dest_full_path, settings.MEDIA_ROOT)
            
        except Exception as e:
            logger.error(f"File copy failed: {e}")
            return None
    
    def list_files(self, subdir=None, year=None, department=None):
        """List files in storage with optional filters"""
        try:
            files = []
            
            # Determine search path
            if subdir and subdir in self.subdirs:
                search_path = self.subdirs[subdir]
            else:
                search_path = self.thesis_storage_path
            
            # Add year filter
            if year:
                search_path = os.path.join(search_path, str(year))
            
            # Add department filter
            if department:
                search_path = os.path.join(search_path, department)
            
            # Walk through directory
            for root, dirs, filenames in os.walk(search_path):
                for filename in filenames:
                    if filename.endswith('.pdf'):
                        file_path = os.path.join(root, filename)
                        relative_path = os.path.relpath(file_path, settings.MEDIA_ROOT)
                        
                        # Get file info
                        stat = os.stat(file_path)
                        files.append({
                            'path': relative_path,
                            'filename': filename,
                            'size': stat.st_size,
                            'last_modified': datetime.fromtimestamp(stat.st_mtime),
                            'directory': os.path.dirname(relative_path)
                        })
            
            return files
            
        except Exception as e:
            logger.error(f"File listing failed: {e}")
            return []
    
    def get_storage_stats(self):
        """Get storage statistics"""
        try:
            stats = {
                'total_files': 0,
                'total_size': 0,
                'by_status': {},
                'by_year': {},
                'by_department': {}
            }
            
            # Walk through all files
            for root, dirs, filenames in os.walk(self.thesis_storage_path):
                for filename in filenames:
                    if filename.endswith('.pdf'):
                        file_path = os.path.join(root, filename)
                        file_size = os.path.getsize(file_path)
                        
                        stats['total_files'] += 1
                        stats['total_size'] += file_size
                        
                        # Parse path for categorization
                        relative_path = os.path.relpath(file_path, self.thesis_storage_path)
                        path_parts = relative_path.split(os.sep)
                        
                        # Categorize by status
                        if len(path_parts) > 0:
                            status = path_parts[0]
                            if status not in stats['by_status']:
                                stats['by_status'][status] = {'count': 0, 'size': 0}
                            stats['by_status'][status]['count'] += 1
                            stats['by_status'][status]['size'] += file_size
                        
                        # Categorize by year
                        if len(path_parts) > 1:
                            year = path_parts[1]
                            if year not in stats['by_year']:
                                stats['by_year'][year] = {'count': 0, 'size': 0}
                            stats['by_year'][year]['count'] += 1
                            stats['by_year'][year]['size'] += file_size
                        
                        # Categorize by department
                        if len(path_parts) > 2:
                            dept = path_parts[2]
                            if dept not in stats['by_department']:
                                stats['by_department'][dept] = {'count': 0, 'size': 0}
                            stats['by_department'][dept]['count'] += 1
                            stats['by_department'][dept]['size'] += file_size
            
            return stats
            
        except Exception as e:
            logger.error(f"Storage stats failed: {e}")
            return {}
    
    def cleanup_orphaned_files(self):
        """Clean up files that don't have corresponding database records"""
        try:
            from .models import Thesis
            
            # Get all thesis files from database
            db_files = set()
            for thesis in Thesis.objects.exclude(document_file__isnull=True).exclude(document_file=''):
                db_files.add(thesis.document_file)
            
            # Get all files in storage
            storage_files = set()
            for root, dirs, filenames in os.walk(self.thesis_storage_path):
                for filename in filenames:
                    if filename.endswith('.pdf'):
                        file_path = os.path.join(root, filename)
                        relative_path = os.path.relpath(file_path, settings.MEDIA_ROOT)
                        storage_files.add(relative_path)
            
            # Find orphaned files
            orphaned_files = storage_files - db_files
            cleaned_count = 0
            
            for orphaned_file in orphaned_files:
                try:
                    full_path = os.path.join(settings.MEDIA_ROOT, orphaned_file)
                    if os.path.exists(full_path):
                        os.remove(full_path)
                        cleaned_count += 1
                        logger.info(f"Cleaned up orphaned file: {orphaned_file}")
                except Exception as e:
                    logger.error(f"Failed to clean up {orphaned_file}: {e}")
            
            logger.info(f"Cleanup completed: {cleaned_count} orphaned files removed")
            return cleaned_count
            
        except Exception as e:
            logger.error(f"Cleanup failed: {e}")
            return 0
