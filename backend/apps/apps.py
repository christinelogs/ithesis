from django.apps import AppConfig
import os
import logging

logger = logging.getLogger(__name__)


class AppsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps'
    
    def ready(self):
        """Run file path validation and repair on startup"""
        # Skip during migrations or when explicitly disabled
        import sys
        if 'migrate' in sys.argv or 'makemigrations' in sys.argv:
            return
        # Avoid starting background loops when running one-off management commands
        if 'purge_deleted_theses' in sys.argv:
            return
        
        # Only run when explicitly enabled (default: true)
        import os
        if os.environ.get('RUN_FILE_VALIDATION', 'true').lower() == 'true':
            try:
                # Run validation in background to avoid blocking startup
                import threading
                def run_validation():
                    try:
                        self.validate_and_repair_file_paths()
                    except Exception as e:
                        logger.error(f"File path validation error: {str(e)}")
                
                # Start validation in background thread
                validation_thread = threading.Thread(target=run_validation, daemon=True)
                validation_thread.start()
            except Exception as e:
                logger.error(f"Failed to start file path validation: {str(e)}")

        # Auto-purge soft-deleted theses older than retention window (default enabled)
        if os.environ.get('RUN_AUTO_PURGE_DELETED_THESES', 'true').lower() == 'true':
            try:
                import threading
                from apps.purge_deleted_theses import auto_purge_loop, DEFAULT_RETENTION_DAYS, DEFAULT_TZ_NAME

                def run_purge_loop():
                    try:
                        auto_purge_loop(retention_days=DEFAULT_RETENTION_DAYS, tz_name=DEFAULT_TZ_NAME)
                    except Exception as e:
                        logger.error(f"Auto-purge loop error: {str(e)}")

                purge_thread = threading.Thread(target=run_purge_loop, daemon=True)
                purge_thread.start()
            except Exception as e:
                logger.error(f"Failed to start auto-purge loop: {str(e)}")
    
    def validate_and_repair_file_paths(self):
        """Validate and repair file paths for all theses on startup with backup restoration"""
        from django.conf import settings
        from apps.models import Thesis
        import os
        import shutil
        
        # Avoid emoji characters in logs (can cause UnicodeEncodeError on some Windows consoles)
        logger.info("Starting comprehensive file path validation and repair...")
        
        repaired_docs = 0
        repaired_summaries = 0
        restored_docs = 0
        restored_summaries = 0
        missing_docs = 0
        missing_summaries = 0
        
        try:
            theses = Thesis.objects.all()
            total = theses.count()
            logger.info(f"Checking {total} theses...")
            
            # Ensure backup directories exist
            backup_theses_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'theses')
            backup_summaries_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'executive_summaries')
            os.makedirs(backup_theses_dir, exist_ok=True)
            os.makedirs(backup_summaries_dir, exist_ok=True)
            
            for thesis in theses:
                # Validate document file
                if thesis.document_file:
                    doc_path = None
                    restored_from_backup = False
                    
                    # Try stored absolute path first
                    if thesis.document_file_absolute_path and os.path.exists(thesis.document_file_absolute_path):
                        doc_path = thesis.document_file_absolute_path
                    # Try Django's file.path
                    elif hasattr(thesis.document_file, 'path') and thesis.document_file.path and os.path.exists(thesis.document_file.path):
                        doc_path = os.path.abspath(thesis.document_file.path)
                    # Try MEDIA_ROOT + relative path
                    else:
                        candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                        if os.path.exists(candidate):
                            doc_path = candidate
                        else:
                            # Search by filename
                            filename = os.path.basename(str(thesis.document_file))
                            theses_root = os.path.join(settings.MEDIA_ROOT, 'theses')
                            if os.path.exists(theses_root):
                                for root, dirs, files in os.walk(theses_root):
                                    if filename in files:
                                        doc_path = os.path.abspath(os.path.join(root, filename))
                                        break
                    
                    # If still not found, try to restore from backup
                    if not doc_path or not os.path.exists(doc_path):
                        filename = os.path.basename(str(thesis.document_file))
                        # Search backups
                        if os.path.exists(backup_theses_dir):
                            for root, dirs, files in os.walk(backup_theses_dir):
                                if filename in files:
                                    backup_path = os.path.join(root, filename)
                                    # Try to restore to expected location
                                    expected_dir = os.path.dirname(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                                    os.makedirs(expected_dir, exist_ok=True)
                                    expected_path = os.path.join(settings.MEDIA_ROOT, str(thesis.document_file))
                                    try:
                                        shutil.copy2(backup_path, expected_path)
                                        doc_path = os.path.abspath(expected_path)
                                        restored_from_backup = True
                                        restored_docs += 1
                                        logger.info(f"Restored document from backup for thesis {thesis.id}")
                                        break
                                    except Exception as e:
                                        logger.warning(f"⚠️ Failed to restore document from backup: {str(e)}")
                    
                    if doc_path and os.path.exists(doc_path):
                        # Update absolute path if missing or incorrect
                        abs_path = os.path.abspath(doc_path)
                        if not thesis.document_file_absolute_path or thesis.document_file_absolute_path != abs_path:
                            thesis.document_file_absolute_path = abs_path
                            thesis.save(update_fields=['document_file_absolute_path'])
                            if not restored_from_backup:
                                repaired_docs += 1
                                logger.info(f"Repaired document path for thesis {thesis.id}")
                    else:
                        missing_docs += 1
                        logger.warning(f"⚠️ Missing document for thesis {thesis.id}: {str(thesis.document_file)}")
                
                # Validate executive summary file
                if thesis.executive_summary_file:
                    summary_path = None
                    restored_from_backup = False
                    
                    # Try stored absolute path first
                    if thesis.executive_summary_absolute_path and os.path.exists(thesis.executive_summary_absolute_path):
                        summary_path = thesis.executive_summary_absolute_path
                    # Try Django's file.path
                    elif hasattr(thesis.executive_summary_file, 'path') and thesis.executive_summary_file.path and os.path.exists(thesis.executive_summary_file.path):
                        summary_path = os.path.abspath(thesis.executive_summary_file.path)
                    # Try MEDIA_ROOT + relative path
                    else:
                        candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file)))
                        if os.path.exists(candidate):
                            summary_path = candidate
                        else:
                            # Search by filename
                            filename = os.path.basename(str(thesis.executive_summary_file))
                            summaries_root = os.path.join(settings.MEDIA_ROOT, 'executive_summaries')
                            if os.path.exists(summaries_root):
                                for root, dirs, files in os.walk(summaries_root):
                                    if filename in files:
                                        summary_path = os.path.abspath(os.path.join(root, filename))
                                        break
                    
                    # If still not found, try to restore from backup
                    if not summary_path or not os.path.exists(summary_path):
                        filename = os.path.basename(str(thesis.executive_summary_file))
                        # Search backups
                        if os.path.exists(backup_summaries_dir):
                            for root, dirs, files in os.walk(backup_summaries_dir):
                                if filename in files:
                                    backup_path = os.path.join(root, filename)
                                    # Try to restore to expected location
                                    expected_dir = os.path.dirname(os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file)))
                                    os.makedirs(expected_dir, exist_ok=True)
                                    expected_path = os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file))
                                    try:
                                        shutil.copy2(backup_path, expected_path)
                                        summary_path = os.path.abspath(expected_path)
                                        restored_from_backup = True
                                        restored_summaries += 1
                                        logger.info(f"Restored executive summary from backup for thesis {thesis.id}")
                                        break
                                    except Exception as e:
                                        logger.warning(f"⚠️ Failed to restore executive summary from backup: {str(e)}")
                    
                    if summary_path and os.path.exists(summary_path):
                        # Update absolute path if missing or incorrect
                        abs_path = os.path.abspath(summary_path)
                        if not thesis.executive_summary_absolute_path or thesis.executive_summary_absolute_path != abs_path:
                            thesis.executive_summary_absolute_path = abs_path
                            thesis.save(update_fields=['executive_summary_absolute_path'])
                            if not restored_from_backup:
                                repaired_summaries += 1
                                logger.info(f"Repaired executive summary path for thesis {thesis.id}")
                    else:
                        missing_summaries += 1
                        logger.warning(f"⚠️ Missing executive summary for thesis {thesis.id}: {str(thesis.executive_summary_file)}")
            
            logger.info("File path validation complete:")
            logger.info(f"   - Repaired documents: {repaired_docs}")
            logger.info(f"   - Repaired summaries: {repaired_summaries}")
            logger.info(f"   - Restored documents from backup: {restored_docs}")
            logger.info(f"   - Restored summaries from backup: {restored_summaries}")
            logger.info(f"   - Missing documents: {missing_docs}")
            logger.info(f"   - Missing summaries: {missing_summaries}")
            
        except Exception as e:
            logger.error(f"❌ Error during file path validation: {str(e)}")
            import traceback
            traceback.print_exc()
