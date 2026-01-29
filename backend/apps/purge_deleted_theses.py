"""
Auto-purge soft-deleted theses older than a retention window.

Design goals:
- Strictly delete ONLY data and files that pertain to the specific Thesis being purged.
- Be safe under concurrency (multiple Django processes/threads) via a cache-based daily lock.
- Use Asia/Manila for "now" when computing the 30-day cutoff (per product requirement).
"""

from __future__ import annotations

import glob
import logging
import os
import time
from dataclasses import dataclass
from datetime import timedelta
from typing import Iterable, Optional

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from apps.soft_delete_utils import has_deleted_fields

try:
    from zoneinfo import ZoneInfo  # py3.9+
except Exception:  # pragma: no cover
    ZoneInfo = None  # type: ignore

logger = logging.getLogger(__name__)


DEFAULT_TZ_NAME = "Asia/Manila"
DEFAULT_RETENTION_DAYS = 30


@dataclass
class PurgeResult:
    examined: int = 0
    purged: int = 0
    skipped: int = 0
    file_deletions: int = 0
    file_delete_failures: int = 0


def _is_safe_media_path(abs_path: str) -> bool:
    """
    Guardrail: Only delete paths that resolve under MEDIA_ROOT.
    This prevents accidentally deleting unrelated files even if DB fields are corrupted.
    """
    try:
        media_root = os.path.abspath(settings.MEDIA_ROOT)
        target = os.path.abspath(abs_path)
        # Ensure MEDIA_ROOT ends with a separator for proper prefix matching
        media_root_norm = media_root.rstrip(os.sep) + os.sep
        target_norm = target.rstrip(os.sep) + os.sep if os.path.isdir(target) else target
        return target_norm.startswith(media_root_norm)
    except Exception:
        return False


def _safe_unlink(abs_path: str) -> bool:
    """Delete a file if it exists and is under MEDIA_ROOT. Returns True if deleted."""
    try:
        if not abs_path:
            return False
        if not _is_safe_media_path(abs_path):
            logger.warning("Auto-purge: refusing to delete path outside MEDIA_ROOT: %s", abs_path)
            return False
        if os.path.exists(abs_path) and os.path.isfile(abs_path):
            os.remove(abs_path)
            return True
        return False
    except Exception as e:
        logger.warning("Auto-purge: failed to delete file %s: %s", abs_path, e)
        return False


def _delete_filefield(file_field) -> bool:
    """
    Delete a Django FileField's underlying file via storage.
    Safe because FileSystemStorage is rooted in MEDIA_ROOT for this project.
    """
    try:
        if not file_field:
            return False
        # FileField.delete() will call storage.delete(name)
        file_field.delete(save=False)
        return True
    except Exception as e:
        logger.warning("Auto-purge: failed to delete FileField %s: %s", getattr(file_field, "name", ""), e)
        return False


def _delete_thumbnails_for_thesis(thesis_id: int) -> int:
    """Delete cached thumbnails for a thesis (thumb_<id>_<hash>.jpg)."""
    deleted = 0
    thumbs_dir = os.path.join(settings.MEDIA_ROOT, "thumbnails")
    pattern = os.path.join(thumbs_dir, f"thumb_{thesis_id}_*.jpg")
    for path in glob.glob(pattern):
        if _safe_unlink(path):
            deleted += 1
    return deleted


def _delete_backups_for_thesis(thesis_id: int, doc_basename: Optional[str], summary_basename: Optional[str]) -> int:
    """
    Delete backups that belong to this thesis only.

    - Thesis document backups are created as: thesis_<id>_<timestamp>_<original_name>
    - Executive summary backups (if any) are searched by filename elsewhere; we only remove:
      - thesis_<id>_* (strong ownership signal), AND
      - exact basename matches for this thesis' current files (best-effort, low collision risk)
    """
    deleted = 0
    backups_root = os.path.join(settings.MEDIA_ROOT, "backups")

    theses_bak_dir = os.path.join(backups_root, "theses")
    for path in glob.glob(os.path.join(theses_bak_dir, f"thesis_{thesis_id}_*")):
        if _safe_unlink(path):
            deleted += 1
    if doc_basename:
        for path in glob.glob(os.path.join(theses_bak_dir, f"*{doc_basename}")):
            # Only remove if it's a thesis_<id>_... backup (avoid broad deletes)
            if os.path.basename(path).startswith(f"thesis_{thesis_id}_"):
                if _safe_unlink(path):
                    deleted += 1

    summaries_bak_dir = os.path.join(backups_root, "executive_summaries")
    for path in glob.glob(os.path.join(summaries_bak_dir, f"thesis_{thesis_id}_*")):
        if _safe_unlink(path):
            deleted += 1
    if summary_basename:
        # Best-effort: delete exact filename matches (not wildcards) under backup dir.
        exact = os.path.join(summaries_bak_dir, summary_basename)
        if _safe_unlink(exact):
            deleted += 1

    return deleted


def purge_deleted_theses(
    *,
    retention_days: int = DEFAULT_RETENTION_DAYS,
    tz_name: str = DEFAULT_TZ_NAME,
    dry_run: bool = False,
    limit: Optional[int] = None,
) -> PurgeResult:
    """
    Permanently delete theses that have been soft-deleted for >= retention_days.

    This deletes:
    - Thesis DB row (and FK-cascaded thesis-owned rows)
    - Thesis-scoped stored files (document, executive summary, generated docs)
    - Thesis-scoped cached thumbnails and backups
    """
    from apps.models import ActivityLog, Thesis  # local import to avoid AppRegistry issues

    result = PurgeResult()

    if not has_deleted_fields():
        logger.info("Auto-purge: soft delete fields not present; skipping purge.")
        return result

    if ZoneInfo is None:
        logger.warning("Auto-purge: ZoneInfo not available; falling back to Django timezone.now()")
        now_local = timezone.now()
    else:
        now_local = timezone.now().astimezone(ZoneInfo(tz_name))

    cutoff = now_local - timedelta(days=retention_days)

    qs = Thesis.objects.filter(deleted_at__isnull=False, deleted_at__lte=cutoff).order_by("deleted_at")
    if limit:
        qs = qs[: int(limit)]

    for thesis in qs.iterator(chunk_size=100):
        result.examined += 1

        thesis_id = thesis.id
        tracking_code = getattr(thesis, "tracking_code", None)
        deleted_at = getattr(thesis, "deleted_at", None)

        # Capture basenames for backup cleanup (best-effort).
        doc_basename = os.path.basename(str(thesis.document_file)) if getattr(thesis, "document_file", None) else None
        summary_basename = os.path.basename(str(thesis.executive_summary_file)) if getattr(thesis, "executive_summary_file", None) else None

        if dry_run:
            logger.info(
                "Auto-purge (dry-run): would purge thesis id=%s tracking=%s deleted_at=%s",
                thesis_id,
                tracking_code,
                deleted_at,
            )
            result.skipped += 1
            continue

        try:
            with transaction.atomic():
                # 1) Delete thesis-scoped files referenced by DB
                # Document file (FileField + absolute path)
                if _delete_filefield(getattr(thesis, "document_file", None)):
                    result.file_deletions += 1
                abs_doc = getattr(thesis, "document_file_absolute_path", None)
                if abs_doc and _safe_unlink(abs_doc):
                    result.file_deletions += 1

                # Executive summary file
                if _delete_filefield(getattr(thesis, "executive_summary_file", None)):
                    result.file_deletions += 1
                abs_sum = getattr(thesis, "executive_summary_absolute_path", None)
                if abs_sum and _safe_unlink(abs_sum):
                    result.file_deletions += 1

                # Generated documents (FK-cascades on thesis.delete, but files need explicit removal)
                try:
                    for doc in thesis.generated_documents.all():
                        if _delete_filefield(getattr(doc, "file", None)):
                            result.file_deletions += 1
                except Exception:
                    # If related_name not available for any reason, ignore.
                    pass

                # 2) Delete cached thumbnails and backups scoped to this thesis
                result.file_deletions += _delete_thumbnails_for_thesis(thesis_id)
                result.file_deletions += _delete_backups_for_thesis(thesis_id, doc_basename, summary_basename)

                # 3) Delete the thesis row (cascades thesis-owned FK rows, but not shared entities)
                thesis.delete()

                # 4) Minimal audit log (no title/abstract to avoid storing sensitive text)
                ActivityLog.objects.create(
                    user=None,
                    action="auto_purge_deleted_thesis",
                    details={
                        "thesis_id": thesis_id,
                        "tracking_code": tracking_code,
                        "deleted_at": deleted_at.isoformat() if deleted_at else None,
                        "purged_at": now_local.isoformat(),
                        "retention_days": retention_days,
                        "timezone": tz_name,
                    },
                )

            result.purged += 1
        except Exception as e:
            result.file_delete_failures += 1
            logger.exception("Auto-purge: failed to purge thesis id=%s tracking=%s: %s", thesis_id, tracking_code, e)

    return result


def run_daily_auto_purge(
    *,
    retention_days: int = DEFAULT_RETENTION_DAYS,
    tz_name: str = DEFAULT_TZ_NAME,
) -> None:
    """
    Runs auto-purge at most once per calendar day (Asia/Manila) using a cache lock.

    Intended to be called from a background thread started in AppConfig.ready().
    """
    if ZoneInfo is None:
        now_local = timezone.now()
        local_date = now_local.date()
    else:
        now_local = timezone.now().astimezone(ZoneInfo(tz_name))
        local_date = now_local.date()

    lock_key = f"ithesis:auto_purge_deleted_theses:{tz_name}:{local_date.isoformat()}"
    # 36h timeout covers restarts and timezone drift; cache.add is atomic for Redis backend.
    acquired = cache.add(lock_key, True, timeout=60 * 60 * 36)
    if not acquired:
        return

    logger.info("Auto-purge: running daily purge for deleted theses (tz=%s, retention=%sd)", tz_name, retention_days)
    res = purge_deleted_theses(retention_days=retention_days, tz_name=tz_name, dry_run=False)
    logger.info(
        "Auto-purge: done (examined=%s purged=%s skipped=%s file_deletions=%s failures=%s)",
        res.examined,
        res.purged,
        res.skipped,
        res.file_deletions,
        res.file_delete_failures,
    )


def auto_purge_loop(
    *,
    retention_days: int = DEFAULT_RETENTION_DAYS,
    tz_name: str = DEFAULT_TZ_NAME,
    initial_delay_seconds: int = 30,
    check_interval_seconds: int = 60 * 60 * 6,  # 6h
) -> None:
    """
    Background loop: periodically attempts to run the daily purge (idempotent via lock).
    """
    try:
        if initial_delay_seconds > 0:
            time.sleep(initial_delay_seconds)
    except Exception:
        # If sleep is interrupted, just proceed
        pass

    while True:
        try:
            run_daily_auto_purge(retention_days=retention_days, tz_name=tz_name)
        except Exception as e:
            logger.exception("Auto-purge: loop error: %s", e)
        try:
            time.sleep(check_interval_seconds)
        except Exception:
            # Continue loop even if sleep errors
            continue


