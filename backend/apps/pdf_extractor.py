"""
PDF Text Extraction Utility
Extracts text from PDF files for AI analysis and tag generation
"""

import os
import logging
from typing import Optional
from django.core.cache import cache

logger = logging.getLogger(__name__)

def extract_pdf_text(file_path: str, max_pages: Optional[int] = None) -> str:
    """
    Extract text from PDF file.
    
    Args:
        file_path: Path to the PDF file
        max_pages: Maximum number of pages to extract (None = all pages)
    
    Returns:
        Extracted text as string
    """
    if not os.path.exists(file_path) or not os.path.isfile(file_path):
        logger.warning(f"PDF file not found: {file_path}")
        return ""
    
    # Try PyPDF2 first (more reliable)
    try:
        import PyPDF2
        return _extract_with_pypdf2(file_path, max_pages)
    except ImportError:
        logger.warning("PyPDF2 not available, trying pdfplumber")
    except Exception as e:
        logger.warning(f"PyPDF2 extraction failed: {e}, trying pdfplumber")
    
    # Fallback to pdfplumber
    try:
        import pdfplumber
        return _extract_with_pdfplumber(file_path, max_pages)
    except ImportError:
        logger.warning("pdfplumber not available, trying pypdf")
    except Exception as e:
        logger.warning(f"pdfplumber extraction failed: {e}, trying pypdf")
    
    # Final fallback to pypdf
    try:
        import pypdf
        return _extract_with_pypdf(file_path, max_pages)
    except ImportError:
        logger.error("No PDF extraction library available (PyPDF2, pdfplumber, or pypdf)")
        return ""
    except Exception as e:
        logger.error(f"PDF extraction failed with all methods: {e}")
        return ""


def _extract_with_pypdf2(file_path: str, max_pages: Optional[int] = None) -> str:
    """Extract text using PyPDF2"""
    import PyPDF2
    
    text_parts = []
    with open(file_path, 'rb') as file:
        pdf_reader = PyPDF2.PdfReader(file)
        total_pages = len(pdf_reader.pages)
        pages_to_extract = min(total_pages, max_pages) if max_pages else total_pages
        
        for page_num in range(pages_to_extract):
            try:
                page = pdf_reader.pages[page_num]
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)
            except Exception as e:
                logger.warning(f"Error extracting page {page_num + 1}: {e}")
                continue
    
    return ' '.join(text_parts)


def _extract_with_pdfplumber(file_path: str, max_pages: Optional[int] = None) -> str:
    """Extract text using pdfplumber (better for complex layouts)"""
    import pdfplumber
    
    text_parts = []
    with pdfplumber.open(file_path) as pdf:
        total_pages = len(pdf.pages)
        pages_to_extract = min(total_pages, max_pages) if max_pages else total_pages
        
        for page_num in range(pages_to_extract):
            try:
                page = pdf.pages[page_num]
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)
            except Exception as e:
                logger.warning(f"Error extracting page {page_num + 1}: {e}")
                continue
    
    return ' '.join(text_parts)


def _extract_with_pypdf(file_path: str, max_pages: Optional[int] = None) -> str:
    """Extract text using pypdf (newer library)"""
    import pypdf
    
    text_parts = []
    with open(file_path, 'rb') as file:
        pdf_reader = pypdf.PdfReader(file)
        total_pages = len(pdf_reader.pages)
        pages_to_extract = min(total_pages, max_pages) if max_pages else total_pages
        
        for page_num in range(pages_to_extract):
            try:
                page = pdf_reader.pages[page_num]
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)
            except Exception as e:
                logger.warning(f"Error extracting page {page_num + 1}: {e}")
                continue
    
    return ' '.join(text_parts)


def get_thesis_pdf_text(thesis_id: int, use_cache: bool = True) -> str:
    """
    Get PDF text for a thesis, with caching.
    
    Args:
        thesis_id: ID of the thesis
        use_cache: Whether to use cache (default: True)
    
    Returns:
        Extracted text from PDF
    """
    cache_key = f'thesis_pdf_text_{thesis_id}'
    
    # Check cache first
    if use_cache:
        cached_text = cache.get(cache_key)
        if cached_text:
            logger.debug(f"Using cached PDF text for thesis {thesis_id}")
            return cached_text
    
    try:
        from apps.models import Thesis
        
        thesis = Thesis.objects.get(id=thesis_id)
        
        # Determine file path
        file_path = None
        
        # Try absolute path first
        if thesis.document_file_absolute_path:
            candidate = thesis.document_file_absolute_path
            if os.path.exists(candidate) and os.path.isfile(candidate):
                file_path = candidate
        
        # Try Django file path
        if not file_path and hasattr(thesis.document_file, 'path') and thesis.document_file.path:
            candidate = os.path.abspath(thesis.document_file.path)
            if os.path.exists(candidate) and os.path.isfile(candidate):
                file_path = candidate
        
        # Try MEDIA_ROOT path
        if not file_path:
            from django.conf import settings
            candidate = os.path.join(settings.MEDIA_ROOT, str(thesis.document_file))
            if os.path.exists(candidate) and os.path.isfile(candidate):
                file_path = candidate
        
        if not file_path:
            logger.warning(f"Could not find PDF file for thesis {thesis_id}")
            return ""
        
        # Extract text (extract all pages for comprehensive analysis)
        text = extract_pdf_text(file_path, max_pages=None)
        
        # Cache the result (24 hours)
        if use_cache and text:
            cache.set(cache_key, text, 86400)  # 24 hours
        
        return text
        
    except Thesis.DoesNotExist:
        logger.warning(f"Thesis {thesis_id} not found")
        return ""
    except Exception as e:
        logger.error(f"Error extracting PDF text for thesis {thesis_id}: {e}")
        return ""

