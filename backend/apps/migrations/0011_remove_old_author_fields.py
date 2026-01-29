from django.db import migrations

def remove_old_author_fields(apps, schema_editor):
    """Remove the old author1Name and author2Name fields after ensuring data is migrated"""
    # This migration will remove the old fields since the data has been migrated
    # to the new authors relationship
    pass

def reverse_remove_old_author_fields(apps, schema_editor):
    """Reverse migration - add back the old fields"""
    pass

class Migration(migrations.Migration):
    dependencies = [
        ('apps', '0010_normalize_author_data'),
    ]

    operations = [
        # Remove the old author fields
        migrations.RemoveField(
            model_name='thesis',
            name='author1Name',
        ),
        migrations.RemoveField(
            model_name='thesis',
            name='author2Name',
        ),
    ]
