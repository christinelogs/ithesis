from django.urls import path
from . import export_views

urlpatterns = [
    path('theses/', export_views.export_theses, name='export_theses'),
    path('activity-logs/', export_views.export_activity_logs, name='export_activity_logs'),
    path('statistics/', export_views.export_statistics, name='export_statistics'),
    path('formats/', export_views.export_formats, name='export_formats'),
]
