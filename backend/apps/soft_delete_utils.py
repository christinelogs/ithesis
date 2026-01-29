"""
Utility functions for soft delete functionality with backward compatibility.
This module handles cases where deleted_at/deleted_by fields may not exist yet.
"""
from django.db import connection
from django.core.exceptions import FieldError
from django.utils import timezone


def has_deleted_fields():
    """
    Check if the Thesis model has deleted_at and deleted_by fields.
    Returns True if fields exist, False otherwise.
    """
    try:
        from apps.models import Thesis
        # Try to access the field - if it doesn't exist, FieldError will be raised
        field = Thesis._meta.get_field('deleted_at')
        return field is not None
    except (FieldError, AttributeError, LookupError):
        return False


def get_thesis_queryset(base_queryset, include_deleted=False):
    """
    Get a queryset that filters out deleted theses (if soft delete is available).
    
    Args:
        base_queryset: Base queryset to filter
        include_deleted: If True, include deleted theses. If False, exclude them.
    
    Returns:
        Filtered queryset
    """
    if not has_deleted_fields():
        # If fields don't exist, return queryset as-is (backward compatibility)
        return base_queryset
    
    if include_deleted:
        # Return all theses including deleted ones
        return base_queryset
    else:
        # Exclude deleted theses
        return base_queryset.filter(deleted_at__isnull=True)


def soft_delete_thesis(thesis, deleted_by_user=None):
    """
    Soft delete a thesis (set deleted_at timestamp).
    
    Args:
        thesis: Thesis instance to delete
        deleted_by_user: User who deleted the thesis (optional)
    
    Returns:
        True if soft delete succeeded, False if fields don't exist (fallback to hard delete)
    """
    if not has_deleted_fields():
        # If fields don't exist, perform hard delete
        thesis.delete()
        return False
    
    # Perform soft delete
    thesis.deleted_at = timezone.now()
    if deleted_by_user and has_deleted_fields():
        try:
            thesis.deleted_by = deleted_by_user
        except (FieldError, AttributeError):
            pass  # Field might not exist
    thesis.save()
    return True


def recover_thesis(thesis):
    """
    Recover a soft-deleted thesis.
    
    Args:
        thesis: Thesis instance to recover
    
    Returns:
        True if recovery succeeded, False if fields don't exist
    """
    if not has_deleted_fields():
        return False
    
    try:
        thesis.deleted_at = None
        thesis.deleted_by = None
        thesis.save()
        return True
    except (FieldError, AttributeError):
        return False


def is_thesis_deleted(thesis):
    """
    Check if a thesis is soft-deleted.
    
    Args:
        thesis: Thesis instance to check
    
    Returns:
        True if deleted, False otherwise (or if fields don't exist)
    """
    if not has_deleted_fields():
        return False
    
    try:
        return thesis.deleted_at is not None
    except (FieldError, AttributeError):
        return False


def get_deleted_thesis_info(thesis):
    """
    Get deletion information from a thesis.
    
    Args:
        thesis: Thesis instance
    
    Returns:
        Dict with deleted_at and deleted_by info, or None if fields don't exist
    """
    if not has_deleted_fields():
        return None
    
    try:
        return {
            'deleted_at': thesis.deleted_at.strftime('%Y-%m-%d %H:%M:%S') if thesis.deleted_at else None,
            'deleted_by': thesis.deleted_by.username if thesis.deleted_by else None,
            'deleted_by_name': thesis.deleted_by.get_full_name() if thesis.deleted_by and thesis.deleted_by.get_full_name() else (thesis.deleted_by.username if thesis.deleted_by else None),
        }
    except (FieldError, AttributeError):
        return None

