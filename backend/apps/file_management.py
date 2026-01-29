"""
File Management Utilities for iThesis System
Ensures file permanence, integrity, and recovery capabilities
"""

import os
import shutil
import hashlib
from django.conf import settings
from django.core.files.storage import default_storage
from django.utils import timezone
from pathlib import Path
import logging

logger = logging.getLogger(__name__)


class FileIntegrityManager:
    """
    Manages file integrity checks, verification, and backup operations
    """
    
    @staticmethod
    def get_file_hash(file_path):
        """Calculate MD5 hash of a file for integrity verification"""
        hash_md5 = hashlib.md5()
        try:
            with open(file_path, "rb") as f:
                for chunk in iter(lambda: f.read(4096), b""):
                    hash_md5.update(chunk)
            return hash_md5.hexdigest()
        except Exception as e:
            logger.error(f"Error calculating hash for {file_path}: {e}")
            return None
    
    @staticmethod
    def verify_file_exists(file_field):
        """
        Verify that a FileField's file actually exists on disk
        Returns: (exists: bool, absolute_path: str, size: int)
        """
        if not file_field:
            return False, None, 0
        
        try:
            # Try multiple path resolution strategies
            paths_to_check = []
            
            # Strategy 1: Django's path attribute
            if hasattr(file_field, 'path'):
                paths_to_check.append(os.path.abspath(file_field.path))
            
            # Strategy 2: MEDIA_ROOT + file path
            paths_to_check.append(
                os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(file_field)))
            )
            
            # Check each path
            for path in paths_to_check:
                if os.path.exists(path) and os.path.isfile(path):
                    size = os.path.getsize(path)
                    if size > 0:
                        return True, path, size
            
            return False, None, 0
        except Exception as e:
            logger.error(f"Error verifying file: {e}")
            return False, None, 0
    
    @staticmethod
    def create_backup(source_file_path, thesis_id):
        """
        Create a backup copy of a thesis file
        Returns: backup_path if successful, None otherwise
        """
        if not os.path.exists(source_file_path):
            logger.warning(f"Source file not found for backup: {source_file_path}")
            return None
        
        try:
            # Create backup directory structure
            backup_root = os.path.join(settings.MEDIA_ROOT, 'backups', 'theses')
            os.makedirs(backup_root, exist_ok=True)
            
            # Generate backup filename with timestamp
            timestamp = timezone.now().strftime('%Y%m%d_%H%M%S')
            original_name = os.path.basename(source_file_path)
            backup_filename = f"thesis_{thesis_id}_{timestamp}_{original_name}"
            backup_path = os.path.join(backup_root, backup_filename)
            
            # Copy file
            shutil.copy2(source_file_path, backup_path)
            
            # Verify backup
            if os.path.exists(backup_path):
                backup_size = os.path.getsize(backup_path)
                source_size = os.path.getsize(source_file_path)
                
                if backup_size == source_size:
                    logger.info(f"✅ Backup created: {backup_path} ({backup_size} bytes)")
                    return backup_path
                else:
                    logger.error(f"❌ Backup size mismatch: source={source_size}, backup={backup_size}")
                    os.remove(backup_path)
                    return None
            
            return None
        except Exception as e:
            logger.error(f"Error creating backup: {e}")
            return None
    
    @staticmethod
    def verify_thesis_files():
        """
        Verify all thesis files in the database exist on disk
        Returns: dict with statistics
        """
        from apps.models import Thesis
        
        stats = {
            'total': 0,
            'verified': 0,
            'missing': 0,
            'empty': 0,
            'errors': []
        }
        
        theses = Thesis.objects.all()
        stats['total'] = theses.count()
        
        for thesis in theses:
            try:
                exists, path, size = FileIntegrityManager.verify_file_exists(thesis.document_file)
                
                if exists and size > 0:
                    stats['verified'] += 1
                elif exists and size == 0:
                    stats['empty'] += 1
                    stats['errors'].append({
                        'thesis_id': thesis.id,
                        'tracking_code': thesis.tracking_code,
                        'issue': 'Empty file',
                        'path': path
                    })
                else:
                    stats['missing'] += 1
                    stats['errors'].append({
                        'thesis_id': thesis.id,
                        'tracking_code': thesis.tracking_code,
                        'issue': 'File not found',
                        'stored_path': str(thesis.document_file)
                    })
            except Exception as e:
                stats['errors'].append({
                    'thesis_id': thesis.id,
                    'tracking_code': getattr(thesis, 'tracking_code', 'N/A'),
                    'issue': f'Verification error: {str(e)}'
                })
        
        return stats
    
    @staticmethod
    def ensure_directory_structure():
        """
        Ensure all required media directories exist with proper permissions
        """
        directories = [
            'theses',
            'executive_summaries',
            'theses/generated',
            'theses/generated/certificate',
            'theses/generated/form',
            'thumbnails',
            'backups',
            'backups/theses',
            'backups/executive_summaries'
        ]
        
        created = []
        for directory in directories:
            full_path = os.path.join(settings.MEDIA_ROOT, directory)
            if not os.path.exists(full_path):
                os.makedirs(full_path, exist_ok=True)
                created.append(directory)
                logger.info(f"✅ Created directory: {full_path}")
        
        return created
    
    @staticmethod
    def cleanup_orphaned_files():
        """
        Find files in media directory that aren't referenced in database
        Returns: list of orphaned file paths
        """
        from apps.models import Thesis, GeneratedDocument
        
        orphaned = []
        
        # Get all file references from database
        db_files = set()
        for thesis in Thesis.objects.all():
            if thesis.document_file:
                db_files.add(str(thesis.document_file))
            if thesis.executive_summary_file:
                db_files.add(str(thesis.executive_summary_file))
        
        for doc in GeneratedDocument.objects.all():
            if doc.file:
                db_files.add(str(doc.file))
        
        # Scan theses directory
        theses_dir = os.path.join(settings.MEDIA_ROOT, 'theses')
        if os.path.exists(theses_dir):
            for root, dirs, files in os.walk(theses_dir):
                for filename in files:
                    full_path = os.path.join(root, filename)
                    relative_path = os.path.relpath(full_path, settings.MEDIA_ROOT)
                    
                    # Check if file is referenced in database
                    if relative_path not in db_files:
                        # Double-check with normalized paths
                        found = False
                        for db_file in db_files:
                            if db_file in relative_path or relative_path in db_file:
                                found = True
                                break
                        
                        if not found:
                            orphaned.append(full_path)
        
        return orphaned


def verify_and_log_file_save(thesis):
    """
    Post-save verification for thesis files
    Should be called after thesis creation/update
    """
    exists, path, size = FileIntegrityManager.verify_file_exists(thesis.document_file)
    
    if exists and size > 0:
        logger.info(f"✅ Thesis {thesis.id} file verified: {path} ({size} bytes)")
        
        # Create backup for important files
        backup_path = FileIntegrityManager.create_backup(path, thesis.id)
        if backup_path:
            logger.info(f"✅ Backup created: {backup_path}")
        
        return True
    else:
        logger.error(f"❌ Thesis {thesis.id} file verification failed")
        
        # Create system note
        try:
            from apps.models import SystemNote
            SystemNote.objects.create(
                title=f"File verification failed for thesis {thesis.id}",
                content=f"Stored path: {thesis.document_file}\nExpected at: {path}",
                category='error',
                severity='high'
            )
        except:
            pass
        
        return False

