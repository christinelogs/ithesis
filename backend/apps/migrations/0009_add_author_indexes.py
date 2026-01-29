from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ('apps', '0008_migrate_authors'),
    ]

    operations = [
        # Add index on Author.name for faster searches
        migrations.RunSQL(
            "CREATE INDEX IF NOT EXISTS idx_author_name ON apps_author (name);",
            reverse_sql="DROP INDEX IF EXISTS idx_author_name;"
        ),
        # Add index on Author.email for future email searches
        migrations.RunSQL(
            "CREATE INDEX IF NOT EXISTS idx_author_email ON apps_author (email);",
            reverse_sql="DROP INDEX IF EXISTS idx_author_email;"
        ),
        # Add composite index for thesis-authors relationship
        migrations.RunSQL(
            "CREATE INDEX IF NOT EXISTS idx_thesis_authors_lookup ON apps_thesis_authors (thesis_id, author_id);",
            reverse_sql="DROP INDEX IF EXISTS idx_thesis_authors_lookup;"
        ),
    ]
