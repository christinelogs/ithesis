from django.urls import path
from . import access_code_views

urlpatterns = [
    path('', access_code_views.list_access_codes, name='list_access_codes'),
    path('generate/', access_code_views.generate_access_codes, name='generate_access_codes'),
    path('verify/', access_code_views.verify_access_code, name='verify_access_code'),
    path('revoke/', access_code_views.revoke_access_code, name='revoke_access_code'),
]
