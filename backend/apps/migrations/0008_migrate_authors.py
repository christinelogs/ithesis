from django.db import migrations

def migrate_authors(apps, schema_editor):
    """Migrate existing author data to the new Author model"""
    Thesis = apps.get_model('apps', 'Thesis')
    Author = apps.get_model('apps', 'Author')
    
    for thesis in Thesis.objects.all():
        # Create authors from existing author1Name and author2Name
        authors_to_create = []
        
        if thesis.author1Name:
            author1, created = Author.objects.get_or_create(
                name=thesis.author1Name,
                defaults={'email': ''}
            )
            authors_to_create.append(author1)
        
        if thesis.author2Name:
            author2, created = Author.objects.get_or_create(
                name=thesis.author2Name,
                defaults={'email': ''}
            )
            authors_to_create.append(author2)
        
        # Add authors to thesis
        for author in authors_to_create:
            thesis.authors.add(author)

def reverse_migrate_authors(apps, schema_editor):
    """Reverse migration - populate old fields from new Author model"""
    Thesis = apps.get_model('apps', 'Thesis')
    
    for thesis in Thesis.objects.all():
        authors = list(thesis.authors.all())
        if authors:
            thesis.author1Name = authors[0].name
            if len(authors) > 1:
                thesis.author2Name = authors[1].name
        thesis.save()

class Migration(migrations.Migration):
    dependencies = [
        ('apps', '0007_author_thesis_authors'),
    ]

    operations = [
        migrations.RunPython(migrate_authors, reverse_migrate_authors),
    ]
