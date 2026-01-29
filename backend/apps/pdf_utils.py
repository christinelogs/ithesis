import os
try:
    import magic  # type: ignore
except Exception:
    magic = None  # Fallback when python-magic is not available (e.g., on Windows)
import mimetypes
from django.core.exceptions import ValidationError
from django.conf import settings

# PDF validation constants
MAX_FILE_SIZE = 25 * 1024 * 1024  # 25MB
ALLOWED_MIME_TYPES = ['application/pdf']
PDF_MAGIC_BYTES = b'%PDF-'

def validate_pdf_file(file):
    """
    Comprehensive PDF file validation including:
    - File size limits
    - MIME type verification
    - Magic bytes validation
    - File extension check
    """
    errors = []
    
    # Check file size
    if file.size > MAX_FILE_SIZE:
        errors.append(f"File size ({file.size / (1024*1024):.1f}MB) exceeds maximum allowed size ({MAX_FILE_SIZE / (1024*1024)}MB)")
    
    # Check file extension
    if not file.name.lower().endswith('.pdf'):
        errors.append("❌ File must have a .pdf extension")
    
    # Check MIME type using python-magic if available; otherwise fall back to mimetypes
    try:
        file.seek(0)
        if magic:
            mime_type = magic.from_buffer(file.read(1024), mime=True)
        else:
            # Fallback: guess from extension; not as strong as magic, combined with header check below
            mime_type, _ = mimetypes.guess_type(file.name)
        if mime_type not in ALLOWED_MIME_TYPES:
            errors.append(f"❌ Invalid file type: {mime_type or 'unknown'}. Only PDF files are allowed.")
        file.seek(0)
    except Exception as e:
        errors.append(f"❌ Could not determine file type: {str(e)}")
    
    # Check PDF magic bytes
    try:
        file.seek(0)
        header = file.read(8)
        if not header.startswith(PDF_MAGIC_BYTES):
            errors.append("❌ This is not a valid PDF file. The file appears to be corrupted or is not a PDF document.")
        file.seek(0)
    except Exception as e:
        errors.append(f"❌ Could not read file header: {str(e)}")
    
    if errors:
        raise ValidationError(errors)
    
    return True

def get_file_size_mb(file):
    """Get file size in MB for display"""
    return round(file.size / (1024 * 1024), 2)

def is_pdf_file(file):
    """Quick check if file appears to be a PDF"""
    try:
        file.seek(0)
        header = file.read(8)
        file.seek(0)
        return header.startswith(PDF_MAGIC_BYTES)
    except:
        return False

def validate_pdf_with_feedback(file):
    """
    Enhanced PDF validation with detailed feedback
    Returns: (is_valid, feedback_message)
    """
    try:
        validate_pdf_file(file)
        return True, "✅ Valid PDF file - ready for upload!"
    except ValidationError as e:
        error_messages = e.messages if hasattr(e, 'messages') else [str(e)]
        feedback = "❌ PDF Validation Failed:\n" + "\n".join(error_messages)
        return False, feedback
    except Exception as e:
        return False, f"❌ Unexpected error during validation: {str(e)}"
