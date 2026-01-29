import hashlib
import logging
from typing import Dict, Any

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

# Celery is optional - fall back to a no-op decorator in dev without Celery
try:
    from celery import shared_task
except Exception:  # pragma: no cover
    def shared_task(func=None, **kwargs):  # type: ignore
        def wrapper(f):
            return f
        return wrapper(func) if func else wrapper


def _build_cache_key(payload: Dict[str, Any]) -> str:
    title = (payload.get('title') or '').strip()
    abstract = (payload.get('abstract') or '').strip()
    keywords = (payload.get('keywords') or '').strip()
    thesis_id = str(payload.get('thesis_id') or '')
    # ETag is independent from PDF length to allow queueing before extraction
    base = f"{thesis_id}|{title}|{abstract}|{keywords}"
    etag = hashlib.md5(base.encode('utf-8')).hexdigest()
    return f"ai_enrich:{etag}"


@shared_task(bind=True, name='apps.generate_ai_tags_task')
def generate_ai_tags_task(self, payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Background task to generate AI tags. Stores result in cache under an ETag-derived key.
    Updates job status for SSE streaming.
    Returns a dict with keys: etag, result
    """
    from .ai_services import ai_service
    from .pdf_extractor import get_thesis_pdf_text

    # Extract job_id from payload if provided (for SSE)
    job_id = payload.pop('_job_id', None)
    
    # Update job status to 'running' if job_id provided (for SSE)
    if job_id:
        cache_key_status = f"ai_job_status:{job_id}"
        meta = cache.get(cache_key_status)
        if meta:
            meta['status'] = 'running'
            cache.set(cache_key_status, meta, 3600)

    title = (payload.get('title') or '').strip()
    abstract = (payload.get('abstract') or '').strip()
    keywords = (payload.get('keywords') or '').strip()
    thesis_id = payload.get('thesis_id')

    pdf_text = ''
    if thesis_id:
        try:
            pdf_text = get_thesis_pdf_text(int(thesis_id), use_cache=True)
        except Exception as e:
            logger.warning(f"AI task: could not extract PDF text for thesis {thesis_id}: {e}")

    cache_key = _build_cache_key(payload)

    # If cached, return immediately
    cached = cache.get(cache_key)
    if cached:
        if job_id:
            # Update job status to done
            cache_key_status = f"ai_job_status:{job_id}"
            meta = cache.get(cache_key_status)
            if meta:
                meta['status'] = 'done'
                cache.set(cache_key_status, meta, 3600)
        return {'etag': cache_key.split(':', 1)[1], 'result': cached}

    ai_result = ai_service.generate_advanced_tags(title, abstract, keywords, pdf_text=pdf_text)
    insights = ai_service.get_content_insights(title, abstract, keywords)

    result = {
        'tags': ai_result.tags,
        'entities': ai_result.entities,
        'categories': ai_result.categories,
        'confidence_scores': ai_result.confidence_scores,
        'insights': insights,
        'processing_time': ai_result.processing_time,
        'pdf_analyzed': bool(pdf_text),
    }

    # Store for a day
    cache.set(cache_key, result, 86400)

    # Update job status to done if job_id provided (for SSE)
    if job_id:
        cache_key_status = f"ai_job_status:{job_id}"
        meta = cache.get(cache_key_status)
        if meta:
            meta['status'] = 'done'
            cache.set(cache_key_status, meta, 3600)

    return {'etag': cache_key.split(':', 1)[1], 'result': result}


