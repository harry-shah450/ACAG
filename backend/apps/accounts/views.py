import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from django.shortcuts import get_object_or_404
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import JuniorEngineer, PasswordResetOTP, RolePermission, User, get_allowed_pages_for_user
from apps.accounts.serializers import (
    ForgotPasswordRequestSerializer,
    JuniorEngineerSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterUserSerializer,
    ResetPasswordSerializer,
    RolePermissionSerializer,
    UserSerializer,
    UserUpdateSerializer,
    VerifyPasswordOTPSerializer,
)
from apps.common.enums import AuditAction, DEFAULT_SUB_ADMIN_PAGES, PORTAL_PAGE_KEYS, UserRole
from apps.common.pagination import StandardResultsSetPagination
from apps.common.permissions import CanManageUsers, IsAdmin
from apps.common.responses import error_response, success_response
from apps.common.utils import log_audit


class LoginView(APIView):
    permission_classes = [AllowAny]

    @swagger_auto_schema(
        operation_summary='User Login',
        operation_description='Enter username and password to authenticate and obtain JWT access and refresh tokens.',
        request_body=LoginSerializer,
        responses={
            200: 'Login successful with access_token and user info',
            400: 'Validation error / missing credentials',
            401: 'Invalid username or password',
        },
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            errors = serializer.errors
            non_field = errors.get('non_field_errors', [])
            if non_field:
                return error_response(
                    code='INVALID_CREDENTIALS',
                    message=str(non_field[0]),
                    status_code=status.HTTP_401_UNAUTHORIZED,
                )
            return error_response(
                code='VALIDATION_ERROR',
                message='Invalid credentials.',
                details=errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)

        log_audit(
            user=user,
            action=AuditAction.LOGIN,
            entity_type='user',
            entity_id=user.id,
            request=request,
        )

        return success_response(
            data={
                'access_token': str(refresh.access_token),
                'refresh_token': str(refresh),
                'user': UserSerializer(user).data,
                'role': user.role,
            },
            message='Login successful.',
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @swagger_auto_schema(
        operation_summary='User Logout',
        operation_description='Blacklist refresh token to log out.',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            properties={'refresh_token': openapi.Schema(type=openapi.TYPE_STRING, description='JWT refresh token')},
            required=['refresh_token'],
        ),
        tags=['Authentication'],
    )
    def post(self, request):
        refresh_token = request.data.get('refresh_token')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass

        log_audit(
            user=request.user,
            action=AuditAction.LOGOUT,
            entity_type='user',
            entity_id=request.user.id,
            request=request,
        )

        return success_response(message='Logout successful.')


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @swagger_auto_schema(
        operation_summary='Get Current Authenticated User',
        operation_description='Retrieve details of the currently logged-in user.',
        tags=['Authentication'],
    )
    def get(self, request):
        return success_response(data=UserSerializer(request.user).data)

    @swagger_auto_schema(
        operation_summary='Update Current User Profile',
        operation_description='Update own profile fields (Sub-Admin cannot change email or username).',
        request_body=ProfileUpdateSerializer,
        tags=['Authentication'],
    )
    def patch(self, request):
        return self._update_profile(request)

    def put(self, request):
        return self._update_profile(request)

    def _update_profile(self, request):
        serializer = ProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Could not update profile.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user = serializer.save()
        return success_response(
            data=UserSerializer(user).data,
            message='Profile updated successfully.',
        )


class UserAvailabilityView(APIView):
    """Check whether email and username are unique before creating or updating a user."""

    permission_classes = [CanManageUsers]

    def get(self, request):
        raw_email = (request.query_params.get('email') or '').strip().lower()
        raw_username = (request.query_params.get('username') or '').strip()
        exclude_id = request.query_params.get('exclude_id')

        base_qs = User.objects.all()
        if exclude_id:
            try:
                base_qs = base_qs.exclude(pk=int(exclude_id))
            except (TypeError, ValueError):
                pass

        email_res = {'checked': False, 'available': True, 'message': ''}
        if raw_email:
            taken = base_qs.filter(email__iexact=raw_email).exists()
            email_res = {
                'checked': True,
                'available': not taken,
                'message': 'This email is already taken.' if taken else 'This email is available.',
            }

        username_res = {'checked': False, 'available': True, 'message': ''}
        if raw_username:
            taken = base_qs.filter(username__iexact=raw_username).exists()
            username_res = {
                'checked': True,
                'available': not taken,
                'message': 'This username is already taken.' if taken else 'This username is available.',
            }

        return success_response(data={'email': email_res, 'username': username_res})


class RegisterUserView(APIView):
    permission_classes = [CanManageUsers]

    @swagger_auto_schema(
        operation_summary='Register User',
        operation_description='Admin-only: register a new system user.',
        request_body=RegisterUserSerializer,
        tags=['Users'],
    )
    def post(self, request):
        serializer = RegisterUserSerializer(
            data=request.data,
            context={'request': request},
        )
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Registration failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.save()
        return success_response(
            data=UserSerializer(user).data,
            message='User registered successfully.',
            status_code=status.HTTP_201_CREATED,
        )


class UserListView(APIView):
    permission_classes = [CanManageUsers]
    pagination_class = StandardResultsSetPagination

    def get(self, request):
        queryset = User.objects.all()

        role = request.query_params.get('role')
        is_active = request.query_params.get('is_active')
        division = request.query_params.get('division')
        district = request.query_params.get('district')
        search = request.query_params.get('search')

        if role:
            queryset = queryset.filter(role=role)
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ('true', '1', 'yes'))
        if division:
            queryset = queryset.filter(division__iexact=division)
        if district:
            queryset = queryset.filter(district__iexact=district)
        if search:
            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request)
        serializer = UserSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class UserDetailView(APIView):
    permission_classes = [CanManageUsers]

    def get_object(self, user_id):
        return get_object_or_404(User, pk=user_id)

    def get(self, request, id):
        user = self.get_object(id)
        return success_response(data=UserSerializer(user).data)

    @swagger_auto_schema(
        operation_summary='Update User (Full)',
        request_body=UserUpdateSerializer,
        tags=['Users'],
    )
    def put(self, request, id):
        return self._update(request, id, partial=False)

    @swagger_auto_schema(
        operation_summary='Update User (Partial)',
        request_body=UserUpdateSerializer,
        tags=['Users'],
    )
    def patch(self, request, id):
        return self._update(request, id, partial=True)

    def _update(self, request, user_id, partial):
        user = self.get_object(user_id)
        serializer = UserUpdateSerializer(
            user,
            data=request.data,
            partial=partial,
            context={'request': request},
        )
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Update failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user = serializer.save()
        return success_response(
            data=UserSerializer(user).data,
            message='User updated successfully.',
        )

    def delete(self, request, id):
        user = self.get_object(id)
        permanent = str(request.query_params.get('permanent', '')).lower() in ('true', '1', 'yes')
        if permanent:
            if not (request.user.role == UserRole.ADMIN or request.user.is_superuser):
                return error_response(
                    code='PERMISSION_DENIED',
                    message='Only Main Admin can delete Sub-Admin accounts.',
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            if user.id == request.user.id or user.role != UserRole.SUB_ADMIN or user.is_superuser:
                return error_response(
                    code='FORBIDDEN_OPERATION',
                    message='Only Sub-Admin accounts can be permanently deleted.',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            before = UserSerializer(user).data
            deleted_id = user.id
            user.delete()
            log_audit(
                user=request.user,
                action=AuditAction.DELETE,
                entity_type='user',
                entity_id=deleted_id,
                before=before,
                request=request,
            )
            return success_response(message='Sub-Admin account deleted permanently.')

        before = UserSerializer(user).data
        user.is_active = False
        user.save(update_fields=['is_active'])

        log_audit(
            user=request.user,
            action=AuditAction.DEACTIVATE,
            entity_type='user',
            entity_id=user.id,
            before=before,
            after=UserSerializer(user).data,
            request=request,
        )

        return success_response(message='User deactivated successfully.')


class UserActivateView(APIView):
    permission_classes = [CanManageUsers]

    def post(self, request, id):
        user = get_object_or_404(User, pk=id)
        before = UserSerializer(user).data
        user.is_active = True
        user.save(update_fields=['is_active'])

        log_audit(
            user=request.user,
            action=AuditAction.ACTIVATE,
            entity_type='user',
            entity_id=user.id,
            before=before,
            after=UserSerializer(user).data,
            request=request,
        )

        return success_response(
            data=UserSerializer(user).data,
            message='User activated successfully.',
        )


class JuniorEngineerListView(APIView):
    """List and create junior engineers in the directory (dashboard data)."""

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsAdmin()]
    pagination_class = StandardResultsSetPagination

    def get(self, request):
        queryset = JuniorEngineer.objects.all()

        division = request.query_params.get('division')
        district = request.query_params.get('district') or request.query_params.get('assigned_district')
        search = request.query_params.get('search')
        is_active = request.query_params.get('is_active')

        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ('true', '1', 'yes'))
        if division:
            queryset = queryset.filter(division__iexact=division)
        if district:
            queryset = queryset.filter(assigned_district__iexact=district)
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
                | Q(cnic__icontains=search)
            )

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request)
        serializer = JuniorEngineerSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    @swagger_auto_schema(
        operation_summary='Register Junior Engineer',
        request_body=JuniorEngineerSerializer,
        tags=['Junior Engineers'],
    )
    def post(self, request):
        data = request.data.copy()
        if not data.get('sr_no'):
            max_sr = JuniorEngineer.objects.all().order_by('-sr_no').first()
            data['sr_no'] = (max_sr.sr_no + 1) if max_sr else 1

        serializer = JuniorEngineerSerializer(data=data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Junior engineer registration failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        engineer = serializer.save()
        log_audit(
            user=request.user if request.user.is_authenticated else None,
            action=AuditAction.CREATE,
            entity_type='junior_engineer',
            entity_id=engineer.id,
            after={'name': engineer.name, 'division': engineer.division},
            request=request,
        )
        return success_response(
            data=JuniorEngineerSerializer(engineer).data,
            message='Junior engineer registered successfully.',
            status_code=status.HTTP_201_CREATED,
        )


class JuniorEngineerDetailView(APIView):
    """Retrieve or update a junior engineer (including active/inactive toggle)."""

    permission_classes = [IsAdmin]

    def get(self, request, id):
        engineer = get_object_or_404(JuniorEngineer, pk=id)
        return success_response(data=JuniorEngineerSerializer(engineer).data)

    def patch(self, request, id):
        engineer = get_object_or_404(JuniorEngineer, pk=id)
        before = {'is_active': engineer.is_active, 'division': engineer.division}
        serializer = JuniorEngineerSerializer(engineer, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Junior engineer update failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        engineer = serializer.save()
        log_audit(
            user=request.user if request.user.is_authenticated else None,
            action=AuditAction.UPDATE,
            entity_type='junior_engineer',
            entity_id=engineer.id,
            before=before,
            after={'is_active': engineer.is_active, 'division': engineer.division},
            request=request,
        )
        return success_response(
            data=JuniorEngineerSerializer(engineer).data,
            message='Junior engineer updated successfully.',
        )

    def delete(self, request, id):
        from apps.projects.models import Project

        engineer = get_object_or_404(JuniorEngineer, pk=id)
        before = {'id': engineer.id, 'name': engineer.name, 'cnic': engineer.cnic, 'division': engineer.division}
        Project.objects.filter(assigned_junior_engineer=engineer).update(assigned_engineer_name='Unassigned')
        deleted_id = engineer.id
        engineer.delete()
        log_audit(
            user=request.user if request.user.is_authenticated else None,
            action=AuditAction.DELETE,
            entity_type='junior_engineer',
            entity_id=deleted_id,
            before=before,
            request=request,
        )
        return success_response(message='Engineer deleted successfully.')



def _find_active_user(identifier):
    """Find an active user matching the given Gmail address (case-insensitive)."""
    return User.objects.filter(
        email__iexact=identifier,
        is_active=True,
    ).order_by('id').first()


def _mask_email(email):
    """Mask local part of an email address for UI feedback."""
    if not email or '@' not in email:
        return ''
    local, domain = email.split('@', 1)
    if len(local) <= 2:
        masked = local[0] + '*' * max(1, len(local) - 1)
    else:
        masked = local[:2] + '*' * (len(local) - 2)
    return f'{masked}@{domain}'


class ForgotPasswordRequestView(APIView):
    """Generate and email a 6-digit OTP for password reset."""

    permission_classes = [AllowAny]

    @swagger_auto_schema(
        operation_summary='Request Password Reset OTP',
        request_body=ForgotPasswordRequestSerializer,
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = ForgotPasswordRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Please provide a valid Gmail address.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        identifier = serializer.validated_data['identifier']
        user = _find_active_user(identifier)
        if not user:
            return error_response(
                code='USER_NOT_FOUND',
                message='No active account found with that Gmail address.',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if not user.email:
            return error_response(
                code='EMAIL_NOT_CONFIGURED',
                message='This account does not have an email address configured.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        otp = f'{secrets.randbelow(900000) + 100000}'
        PasswordResetOTP.objects.create(
            user=user,
            otp_hash=make_password(otp),
            expires_at=timezone.now() + timedelta(minutes=10),
        )

        send_mail(
            subject='Vigilant Site - Password Reset OTP',
            message=(
                f'Hello {user.username},\n\n'
                f'Your password reset OTP code is: {otp}\n'
                f'This code will expire in 10 minutes.\n\n'
                f'If you did not request a password reset, please ignore this email.'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )

        response_data = {
            'email_masked': _mask_email(user.email),
            'expires_in_minutes': 10,
        }
        if settings.DEBUG and settings.EMAIL_BACKEND.endswith('console.EmailBackend'):
            response_data['dev_otp'] = otp

        return success_response(
            data=response_data,
            message=f'OTP sent to {_mask_email(user.email)}.',
        )


class VerifyPasswordOTPView(APIView):
    """Verify the 6-digit password reset OTP and issue a short-lived reset token."""

    permission_classes = [AllowAny]

    @swagger_auto_schema(
        operation_summary='Verify Password Reset OTP',
        request_body=VerifyPasswordOTPSerializer,
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = VerifyPasswordOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Invalid OTP input.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        identifier = serializer.validated_data['identifier']
        otp = serializer.validated_data['otp']
        user = _find_active_user(identifier)
        if not user:
            return error_response(
                code='INVALID_OTP',
                message='Invalid or expired OTP.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        record = (
            PasswordResetOTP.objects.filter(
                user=user,
                is_used=False,
                expires_at__gt=timezone.now(),
            )
            .order_by('-created_at')
            .first()
        )
        if not record:
            return error_response(
                code='OTP_EXPIRED',
                message='OTP is invalid or has expired. Please request a new OTP.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if record.attempts >= 5:
            record.is_used = True
            record.save(update_fields=['is_used'])
            return error_response(
                code='OTP_LOCKED',
                message='Too many invalid attempts. Please request a new OTP.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if not check_password(otp, record.otp_hash):
            record.attempts += 1
            record.save(update_fields=['attempts'])
            return error_response(
                code='INVALID_OTP',
                message='Incorrect OTP code. Please check your email and try again.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        reset_token = secrets.token_urlsafe(32)
        record.is_verified = True
        record.reset_token = reset_token
        record.save(update_fields=['is_verified', 'reset_token'])

        return success_response(
            data={'reset_token': reset_token},
            message='OTP verified. Please enter your new password.',
        )


class ResetPasswordView(APIView):
    """Save a new password using a verified reset token."""

    permission_classes = [AllowAny]

    @swagger_auto_schema(
        operation_summary='Reset Password with Verified OTP Token',
        request_body=ResetPasswordSerializer,
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Please check your password inputs.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        identifier = serializer.validated_data['identifier']
        reset_token = serializer.validated_data['reset_token']
        new_password = serializer.validated_data['new_password']

        user = _find_active_user(identifier)
        if not user:
            return error_response(
                code='INVALID_TOKEN',
                message='Invalid or expired password reset session.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        record = (
            PasswordResetOTP.objects.filter(
                user=user,
                is_verified=True,
                is_used=False,
                expires_at__gt=timezone.now(),
            )
            .order_by('-created_at')
            .first()
        )
        if not record or not record.reset_token or not secrets.compare_digest(record.reset_token, reset_token):
            return error_response(
                code='INVALID_TOKEN',
                message='Password reset session expired. Please verify your OTP again.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save(update_fields=['password'])

        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        log_audit(
            user=user,
            action=AuditAction.UPDATE,
            entity_type='user',
            entity_id=user.id,
            after={'password_reset': True},
            request=request,
        )

        return success_response(
            message='Password updated successfully. You can now log in.',
        )


class RolePermissionView(APIView):
    """Get current portal role permissions or update Sub-Admin allowed pages (Admin only)."""

    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated()]
        return [IsAdmin()]

    def _build_payload(self):
        config = RolePermission.objects.filter(role=UserRole.SUB_ADMIN).first()
        valid_set = set(PORTAL_PAGE_KEYS)
        sub_admin_pages = (
            [p for p in (config.allowed_pages or []) if p in valid_set]
            if config is not None
            else list(DEFAULT_SUB_ADMIN_PAGES)
        )
        return {
            'available_pages': list(PORTAL_PAGE_KEYS),
            'roles': {
                UserRole.ADMIN: list(PORTAL_PAGE_KEYS),
                UserRole.SUB_ADMIN: sub_admin_pages,
            },
        }

    def get(self, request):
        return success_response(data=self._build_payload())

    def put(self, request):
        return self._update_permissions(request)

    def patch(self, request):
        return self._update_permissions(request)

    def _update_permissions(self, request):
        serializer = RolePermissionSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Invalid role permissions payload.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        allowed_pages = serializer.validated_data['allowed_pages']
        config, _ = RolePermission.objects.get_or_create(role=UserRole.SUB_ADMIN)
        before = list(config.allowed_pages or [])
        config.allowed_pages = allowed_pages
        config.updated_by = request.user
        config.save()

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='role_permission',
            entity_id=config.id,
            before={'role': UserRole.SUB_ADMIN, 'allowed_pages': before},
            after={'role': UserRole.SUB_ADMIN, 'allowed_pages': allowed_pages},
            request=request,
        )

        return success_response(
            data=self._build_payload(),
            message='Sub-Admin page permissions updated successfully.',
        )
