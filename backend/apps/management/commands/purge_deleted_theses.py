"""
Management command: permanently purge soft-deleted theses older than N days.

This is primarily for manual verification / one-off runs. The system also runs
an automatic daily purge via AppConfig.ready() background loop.
"""

from django.core.management.base import BaseCommand

from apps.purge_deleted_theses import DEFAULT_RETENTION_DAYS, DEFAULT_TZ_NAME, purge_deleted_theses


class Command(BaseCommand):
    help = "Permanently delete soft-deleted theses older than the retention window (default: 30 days)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--days",
            type=int,
            default=DEFAULT_RETENTION_DAYS,
            help=f"Retention window in days (default: {DEFAULT_RETENTION_DAYS})",
        )
        parser.add_argument(
            "--tz",
            type=str,
            default=DEFAULT_TZ_NAME,
            help=f"Timezone name for cutoff computations (default: {DEFAULT_TZ_NAME})",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print what would be purged but do not delete anything.",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            help="Limit number of theses processed (useful for testing).",
        )

    def handle(self, *args, **options):
        days = int(options["days"])
        tz_name = str(options["tz"])
        dry_run = bool(options["dry_run"])
        limit = options.get("limit")

        self.stdout.write(
            f"Purging deleted theses older than {days} days (tz={tz_name})"
            + (" [DRY RUN]" if dry_run else "")
            + (f" (limit={limit})" if limit else "")
        )

        res = purge_deleted_theses(retention_days=days, tz_name=tz_name, dry_run=dry_run, limit=limit)

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. examined={res.examined} purged={res.purged} skipped={res.skipped} "
                f"file_deletions={res.file_deletions} failures={res.file_delete_failures}"
            )
        )


