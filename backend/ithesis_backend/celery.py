import os
from django.conf import settings

# Celery is optional; this module must not crash if missing
try:
    from celery import Celery
except Exception:  # pragma: no cover - optional dependency
    Celery = None

app = None

if getattr(settings, 'ASYNC_NLP_ENABLED', False) and Celery is not None:
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ithesis_backend.settings')
    app = Celery('ithesis')
    app.config_from_object('django.conf:settings', namespace='CELERY')
    app.autodiscover_tasks()


