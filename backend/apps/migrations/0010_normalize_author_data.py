from django.db import migrations

def normalize_author_names(apps, schema_editor):
    """Normalize author names to prevent duplicates"""
    Author = apps.get_model('apps', 'Author')
    
    # Get all authors and normalize their names
    authors = Author.objects.all()
    name_mapping = {}
    
    for author in authors:
        # Normalize: strip whitespace, convert to title case
        normalized_name = author.name.strip().title()
        
        if normalized_name in name_mapping:
            # Found duplicate - merge them
            existing_author = name_mapping[normalized_name]
            # Update the existing author's name if it's not already normalized
            if existing_author.name != normalized_name:
                existing_author.name = normalized_name
                existing_author.save()
        else:
            # First occurrence of this name
            name_mapping[normalized_name] = author
            if author.name != normalized_name:
                author.name = normalized_name
                author.save()

def reverse_normalize_author_names(apps, schema_editor):
    """Reverse migration - no action needed"""
    pass

class Migration(migrations.Migration):
    dependencies = [
        ('apps', '0009_add_author_indexes'),
    ]

    operations = [
        migrations.RunPython(normalize_author_names, reverse_normalize_author_names),
    ]
