from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework import status
from django.contrib.auth.decorators import login_required
from django.utils import timezone
from .models import AccessCode
import json
from drf_spectacular.utils import extend_schema, OpenApiExample, OpenApiParameter
from drf_spectacular.types import OpenApiTypes

@extend_schema(
    operation_id='access_codes_list',
    summary='List Access Codes',
    description='List all access codes with status and usage metadata.',
    responses={
        200: OpenApiTypes.OBJECT,
        403: OpenApiTypes.OBJECT,
    },
    tags=['Access Codes']
)
@api_view(['GET'])
@permission_classes([IsAdminUser])
def list_access_codes(request):
    """List all access codes with their status"""
    try:
        # Return all codes, not just current batch
        all_codes = AccessCode.objects.all().order_by('-created_at')
        
        codes_data = []
        for code in all_codes:
            codes_data.append({
                'id': code.id,
                'code': code.code,
                'status': code.status,
                'used_at': code.used_at.isoformat() if code.used_at else None,
                'used_by_name': code.used_by_name,
                'used_by_email': code.used_by_email,
                'created_at': code.created_at.isoformat(),
                'display_date': code.used_at.strftime('%Y-%m-%d %H:%M') if code.used_at else '-'
            })
        
        # Check if new batch can be generated
        can_generate = AccessCode.can_generate_new_batch()
        
        return Response({
            'codes': codes_data,
            'can_generate_new': can_generate,
            'total_codes': len(codes_data),
            'used_codes': len([c for c in codes_data if c['status'] == 'used']),
            'unused_codes': len([c for c in codes_data if c['status'] == 'unused'])
        })
        
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@extend_schema(
    operation_id='access_codes_generate',
    summary='Generate Access Codes',
    description='Generate a new batch of access codes (1-50).',
    request=OpenApiTypes.OBJECT,
    responses={
        200: OpenApiTypes.OBJECT,
        400: OpenApiTypes.OBJECT,
        403: OpenApiTypes.OBJECT,
    },
    tags=['Access Codes']
)
@api_view(['POST'])
@permission_classes([IsAdminUser])
def generate_access_codes(request):
    """Generate new batch of access codes"""
    try:
        # Check if we can generate new codes
        if not AccessCode.can_generate_new_batch():
            return Response({
                'error': 'Cannot generate new codes. All existing codes must be used first.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        count = request.data.get('count', 10)
        if count < 1 or count > 50:
            return Response({
                'error': 'Count must be between 1 and 50'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Generate new batch
        new_codes = AccessCode.generate_batch(count=count, created_by=request.user)
        
        codes_data = []
        for code in new_codes:
            codes_data.append({
                'id': code.id,
                'code': code.code,
                'status': code.status,
                'used_at': None,
                'used_by_name': '',
                'used_by_email': '',
                'created_at': code.created_at.isoformat(),
                'display_date': '-'
            })
        
        return Response({
            'message': f'Successfully generated {len(new_codes)} access codes',
            'codes': codes_data,
            'can_generate_new': False  # Just generated, so can't generate again
        })
        
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@extend_schema(
    operation_id='access_codes_verify',
    summary='Verify Access Code',
    description='Verify and mark an access code as used.',
    request=OpenApiTypes.OBJECT,
    responses={
        200: OpenApiTypes.OBJECT,
        400: OpenApiTypes.OBJECT,
    },
    tags=['Access Codes']
)
@api_view(['POST'])
def verify_access_code(request):
    """Verify and mark access code as used"""
    try:
        data = request.data
        code = data.get('code', '').strip()
        name = data.get('name', '').strip()
        email = data.get('email', '').strip()
        
        if not code:
            return Response({'error': 'Access code is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            access_code = AccessCode.objects.get(code=code)
        except AccessCode.DoesNotExist:
            return Response({'error': 'invalid'}, status=status.HTTP_400_BAD_REQUEST)
        
        if access_code.status == 'used':
            return Response({'error': 'used'}, status=status.HTTP_400_BAD_REQUEST)
        
        if access_code.status == 'revoked':
            return Response({'error': 'expired'}, status=status.HTTP_400_BAD_REQUEST)
        
        # Mark as used
        access_code.mark_as_used(used_by_name=name, used_by_email=email)
        
        return Response({
            'ok': True,
            'message': 'Access code verified successfully'
        })
        
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@extend_schema(
    operation_id='access_codes_revoke',
    summary='Revoke Access Code',
    description='Revoke an unused access code by id.',
    request=OpenApiTypes.OBJECT,
    responses={
        200: OpenApiTypes.OBJECT,
        400: OpenApiTypes.OBJECT,
        404: OpenApiTypes.OBJECT,
        403: OpenApiTypes.OBJECT,
    },
    tags=['Access Codes']
)
@api_view(['POST'])
@permission_classes([IsAdminUser])
def revoke_access_code(request):
    """Revoke a specific access code"""
    try:
        code_id = request.data.get('id')
        if not code_id:
            return Response({'error': 'Code ID is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            access_code = AccessCode.objects.get(id=code_id)
        except AccessCode.DoesNotExist:
            return Response({'error': 'Access code not found'}, status=status.HTTP_404_NOT_FOUND)
        
        if access_code.status == 'used':
            return Response({'error': 'Cannot revoke used code'}, status=status.HTTP_400_BAD_REQUEST)
        
        access_code.status = 'revoked'
        access_code.save()
        
        return Response({'message': 'Access code revoked successfully'})
        
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
