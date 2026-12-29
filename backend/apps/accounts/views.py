import re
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

from apps.accounts.models import JuniorEngineer, PasswordResetOTP, User
from apps.accounts.account_linking import (
    is_cnic_registered,
    is_phone_registered,
    sync_supabase_mobile_project,
    sync_supabase_mobile_user_status,
)
from apps.accounts.serializers import (
    ForgotPasswordRequestSerializer,
    JuniorEngineerSerializer,
    LoginOTPRequestSerializer,
    LoginOTPVerifySerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterUserSerializer,
    ResetPasswordSerializer,
    UserSerializer,
    UserUpdateSerializer,
    VerifyPasswordOTPSerializer,
)
from apps.common.enums import AuditAction, NotificationPriority, NotificationType, UserRole
from apps.common.models import AuditLog, SystemSettings
from apps.common.pagination import StandardResultsSetPagination
from apps.common.permissions import CanManageUsers, IsAdmin
from apps.common.responses import error_response, success_response
from apps.common.utils import get_client_ip, get_user_agent, log_audit
from apps.common.views import create_portal_notification


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = 'auth'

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
        raw_email = (request.data.get('email') or '').strip()
        raw_username = (request.data.get('username') or '').strip()
        identifier = raw_email or raw_username
        client_ip = get_client_ip(request)
        user_agent = get_user_agent(request)
        candidate = None
        if raw_email and '@' in raw_email:
            candidate = User.objects.filter(email__iexact=raw_email.lower()).order_by('id').first()
        elif raw_username:
            if '@' in raw_username:
                candidate = User.objects.filter(email__iexact=raw_username.lower()).order_by('id').first()
            else:
                candidate = User.objects.filter(username__iexact=raw_username).order_by('id').first()

        now = timezone.now()
        policy = SystemSettings.get_solo()
        max_attempts = max(1, int(policy.max_failed_login_attempts or 5))
        ip_burst_threshold = max(12, max_attempts * 4)

        if client_ip and request.data.get('password'):
            recent_ip_failures = AuditLog.objects.filter(
                entity_type='failed_login',
                ip_address=client_ip,
                created_at__gte=now - timedelta(minutes=15),
            ).count()
            if recent_ip_failures >= ip_burst_threshold:
                log_audit(
                    user=candidate,
                    action=AuditAction.UPDATE,
                    entity_type='suspicious_activity',
                    entity_id=candidate.id if candidate else None,
                    after={
                        'event': 'ip_burst_failed_logins',
                        'identifier': identifier[:120],
                        'ip_address': client_ip,
                        'recent_failures': recent_ip_failures,
                    },
                    request=request,
                )
                create_portal_notification(
                    notif_type=NotificationType.RECTIFICATION_ISSUED,
                    title='Suspicious Activity: Repeated Failed Logins from IP',
                    body=f'{recent_ip_failures} failed login attempts detected from IP {client_ip} within 15 minutes.',
                    priority=NotificationPriority.HIGH,
                )
                return error_response(
                    code='SUSPICIOUS_ACTIVITY_BLOCKED',
                    message='Too many failed login attempts from this network. Please try again later.',
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                )

        if candidate and candidate.locked_until:
            if candidate.locked_until > now:
                remaining_mins = max(1, int((candidate.locked_until - now).total_seconds() // 60) + 1)
                return error_response(
                    code='ACCOUNT_LOCKED',
                    message=(
                        f'Account temporarily locked due to too many failed login attempts. '
                        f'Try again in {remaining_mins} minute(s) or use Forgot Password.'
                    ),
                    status_code=status.HTTP_423_LOCKED,
                )
            candidate.failed_login_attempts = 0
            candidate.locked_until = None
            candidate.save(update_fields=['failed_login_attempts', 'locked_until'])

        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            errors = serializer.errors
            non_field = errors.get('non_field_errors', [])
            if non_field:
                if request.data.get('password'):
                    log_audit(
                        user=candidate,
                        action=AuditAction.LOGIN,
                        entity_type='failed_login',
                        entity_id=candidate.id if candidate else None,
                        after={
                            'identifier': identifier[:120],
                            'reason': str(non_field[0])[:180],
                            'ip_address': client_ip or '',
                        },
                        request=request,
                    )
                if candidate and candidate.is_active and request.data.get('password'):
                    candidate.failed_login_attempts = int(candidate.failed_login_attempts or 0) + 1
                    if candidate.failed_login_attempts >= max_attempts:
                        candidate.locked_until = now + timedelta(minutes=15)
                        candidate.save(update_fields=['failed_login_attempts', 'locked_until'])
                        log_audit(
                            user=candidate,
                            action=AuditAction.UPDATE,
                            entity_type='security_lockout',
                            entity_id=candidate.id,
                            after={
                                'failed_login_attempts': candidate.failed_login_attempts,
                                'max_failed_login_attempts': max_attempts,
                                'locked_minutes': 15,
                                'ip_address': client_ip or '',
                            },
                            request=request,
                        )
                        create_portal_notification(
                            notif_type=NotificationType.RECTIFICATION_ISSUED,
                            title=f'Failed Login Alert: Account Locked ({candidate.username})',
                            body=(
                                f'{candidate.email or candidate.username} reached {max_attempts} failed login attempts '
                                f'from IP {client_ip or "unknown"} and was locked for 15 minutes.'
                            ),
                            priority=NotificationPriority.HIGH,
                        )
                        return error_response(
                            code='ACCOUNT_LOCKED',
                            message=(
                                f'Maximum failed login attempts ({max_attempts}) reached. '
                                f'Account locked for 15 minutes or reset via Forgot Password.'
                            ),
                            status_code=status.HTTP_423_LOCKED,
                        )
                    candidate.save(update_fields=['failed_login_attempts'])
                    if candidate.failed_login_attempts >= max(2, max_attempts - 1):
                        create_portal_notification(
                            notif_type=NotificationType.RECTIFICATION_ISSUED,
                            title=f'Failed Login Warning: {candidate.username}',
                            body=(
                                f'{candidate.failed_login_attempts} failed login attempt(s) on '
                                f'{candidate.email or candidate.username} from IP {client_ip or "unknown"}.'
                            ),
                            priority=NotificationPriority.HIGH,
                        )
                    remaining = max_attempts - candidate.failed_login_attempts
                    return error_response(
                        code='INVALID_CREDENTIALS',
                        message=f'{non_field[0]} ({remaining} attempt(s) remaining before lockout.)',
                        status_code=status.HTTP_401_UNAUTHORIZED,
                    )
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
        portal_mode = str(request.data.get('portal') or 'admin').strip().lower()
        if portal_mode != 'mobile' and not (user.role == UserRole.ADMIN or user.is_superuser):
            log_audit(
                user=user,
                action=AuditAction.LOGIN,
                entity_type='failed_login',
                entity_id=user.id,
                after={
                    'identifier': identifier[:120],
                    'reason': 'non_admin_web_portal_attempt',
                    'ip_address': client_ip or '',
                },
                request=request,
            )
            return error_response(
                code='ADMIN_PORTAL_ONLY',
                message=(
                    'Only Administrator accounts can sign in to the ACAG Web Portal. '
                    'Field Engineers and House Owners must sign in on the ACAG Mobile App.'
                ),
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if user.failed_login_attempts or user.locked_until is not None:
            user.failed_login_attempts = 0
            user.locked_until = None
            user.save(update_fields=['failed_login_attempts', 'locked_until'])
        refresh = RefreshToken.for_user(user)

        prior_ips = list(
            AuditLog.objects.filter(
                user=user,
                action=AuditAction.LOGIN,
                entity_type='user',
            )
            .exclude(ip_address__isnull=True)
            .values_list('ip_address', flat=True)[:25]
        )
        is_new_ip = bool(client_ip and prior_ips and client_ip not in prior_ips)

        log_audit(
            user=user,
            action=AuditAction.LOGIN,
            entity_type='user',
            entity_id=user.id,
            after={
                'portal': portal_mode,
                'ip_address': client_ip or '',
                'new_ip_detected': is_new_ip,
                'device': user_agent[:120],
            },
            request=request,
        )

        if is_new_ip:
            log_audit(
                user=user,
                action=AuditAction.LOGIN,
                entity_type='suspicious_activity',
                entity_id=user.id,
                after={
                    'event': 'new_ip_login',
                    'ip_address': client_ip,
                    'previous_ips': prior_ips[:3],
                },
                request=request,
            )
            create_portal_notification(
                notif_type=NotificationType.RECTIFICATION_ISSUED,
                title=f'Suspicious Activity: New IP Login ({user.username})',
                body=f'{user.email or user.username} signed in from a new IP address ({client_ip}).',
                priority=NotificationPriority.HIGH,
            )

        payload = {
            'access_token': str(refresh.access_token),
            'refresh_token': str(refresh),
            'user': UserSerializer(user).data,
            'role': user.role,
            'requires_otp': False,
            'must_change_password': False,
        }

        return success_response(
            data=payload,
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
        refresh_token = request.data.get('refresh_token') or request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass

        reason = (request.data.get('reason') or '').strip()
        log_audit(
            user=request.user,
            action=AuditAction.LOGOUT,
            entity_type='user',
            entity_id=request.user.id,
            after={'reason': reason} if reason else None,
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
        operation_description='Update own profile fields.',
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
    """Check whether email, username, CNIC, and phone are unique before creating or updating a record."""

    permission_classes = [CanManageUsers]

    def get(self, request):
        raw_email = (request.query_params.get('email') or '').strip().lower()
        raw_username = (request.query_params.get('username') or '').strip()
        raw_cnic = (request.query_params.get('cnic') or '').strip()
        raw_phone = (request.query_params.get('phone') or '').strip()
        exclude_id = request.query_params.get('exclude_id')

        exclude_id_int = None
        base_qs = User.objects.all()
        if exclude_id:
            try:
                exclude_id_int = int(exclude_id)
                base_qs = base_qs.exclude(pk=exclude_id_int)
            except (TypeError, ValueError):
                exclude_id_int = None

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

        cnic_res = {'checked': False, 'available': True, 'message': ''}
        if raw_cnic and len(re.sub(r'\D', '', raw_cnic)) == 13:
            taken = is_cnic_registered(raw_cnic, exclude_user_id=exclude_id_int)
            cnic_res = {
                'checked': True,
                'available': not taken,
                'message': 'CNIC already registered.' if taken else 'This CNIC is available.',
            }

        phone_res = {'checked': False, 'available': True, 'message': ''}
        if raw_phone and re.fullmatch(r'\+92\d{10}', raw_phone):
            taken = is_phone_registered(raw_phone, exclude_user_id=exclude_id_int)
            phone_res = {
                'checked': True,
                'available': not taken,
                'message': 'Contact phone already registered.' if taken else 'This contact phone is available.',
            }

        return success_response(data={'email': email_res, 'username': username_res, 'cnic': cnic_res, 'phone': phone_res})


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
                    message='Only Admin can permanently delete accounts.',
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            if user.id == request.user.id or user.is_superuser:
                return error_response(
                    code='FORBIDDEN_OPERATION',
                    message='Cannot permanently delete your own account or a superuser.',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            before = UserSerializer(user).data
            deleted_id = user.id
            deleted_email = user.email
            deleted_role = user.role
            user.delete()
            if deleted_role in (UserRole.FIELD_ENGINEER, UserRole.HOUSE_OWNER):
                sync_supabase_mobile_user_status(
                    email=deleted_email,
                    is_active=False,
                    delete_account=True,
                )
            log_audit(
                user=request.user,
                action=AuditAction.DELETE,
                entity_type='user',
                entity_id=deleted_id,
                before=before,
                request=request,
            )
            return success_response(message='User account deleted permanently.')

        before = UserSerializer(user).data
        user.is_active = False
        user.save(update_fields=['is_active'])
        if user.role in (UserRole.FIELD_ENGINEER, UserRole.HOUSE_OWNER):
            sync_supabase_mobile_user_status(email=user.email, is_active=False)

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
        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=['is_active', 'failed_login_attempts', 'locked_until'])
        if user.role in (UserRole.FIELD_ENGINEER, UserRole.HOUSE_OWNER):
            sync_supabase_mobile_user_status(email=user.email, is_active=True)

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
        if engineer.user_id:
            linked_user = engineer.user
            updated_fields = []
            if linked_user.is_active != engineer.is_active:
                linked_user.is_active = engineer.is_active
                updated_fields.append('is_active')
            if updated_fields:
                linked_user.save(update_fields=updated_fields)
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
        affected_projects = list(Project.objects.filter(assigned_junior_engineer=engineer))
        Project.objects.filter(assigned_junior_engineer=engineer).update(
            assigned_engineer=None,
            assigned_junior_engineer=None,
            assigned_engineer_name='Unassigned',
        )
        linked_user = engineer.user
        eng_email = engineer.email or (linked_user.email if linked_user else '')
        deleted_id = engineer.id
        engineer.delete()
        if linked_user and not linked_user.is_superuser and linked_user.role == UserRole.FIELD_ENGINEER:
            linked_user.delete()
        for proj in affected_projects:
            proj.assigned_engineer = None
            proj.assigned_junior_engineer = None
            proj.assigned_engineer_name = 'Unassigned'
            sync_supabase_mobile_project(proj, clear_assigned_engineer=True)
        if eng_email:
            sync_supabase_mobile_user_status(email=eng_email, is_active=False, delete_account=True)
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
    throttle_scope = 'auth'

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
    throttle_scope = 'auth'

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
            data={
                'reset_token': reset_token,
                'must_change_password': bool(user.must_change_password),
                'next_step': 'SET_NEW_PASSWORD',
            },
            message='OTP verified. Please enter your new password.',
        )


class ResetPasswordView(APIView):
    """Save a new password using a verified reset token."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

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
        user.must_change_password = False
        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=['password', 'must_change_password', 'failed_login_attempts', 'locked_until'])

        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        refresh = RefreshToken.for_user(user)
        log_audit(
            user=user,
            action=AuditAction.UPDATE,
            entity_type='user',
            entity_id=user.id,
            after={'password_reset': True, 'must_change_password': False},
            request=request,
        )

        return success_response(
            data={
                'access_token': str(refresh.access_token),
                'refresh_token': str(refresh),
                'user': UserSerializer(user).data,
                'role': user.role,
                'must_change_password': False,
            },
            message='Password updated successfully. You are now signed in.',
        )


class LoginOTPRequestView(APIView):
    """Send a 6-digit login verification OTP to a registered user's email."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

    @swagger_auto_schema(
        operation_summary='Request Login OTP via Email',
        request_body=LoginOTPRequestSerializer,
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = LoginOTPRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Please enter a valid email address.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data['email']
        password = serializer.validated_data.get('password') or ''
        user = _find_active_user(email)
        if not user:
            return error_response(
                code='USER_NOT_FOUND',
                message='No active account found with that email address.',
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if password and not user.check_password(password):
            return error_response(
                code='INVALID_CREDENTIALS',
                message='Invalid email address or password.',
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        otp = f'{secrets.randbelow(900000) + 100000}'
        PasswordResetOTP.objects.create(
            user=user,
            otp_hash=make_password(otp),
            expires_at=timezone.now() + timedelta(minutes=10),
        )

        display_name = user.get_full_name() or user.username
        send_mail(
            subject='Vigilant Site (ACAG) - Account Login OTP',
            message=(
                f'Hello {display_name} ({user.get_role_display()}),\n\n'
                f'Your login verification OTP code is: {otp}\n'
                f'This code expires in 10 minutes. Enter it to sign in directly to your ACAG account.\n\n'
                f'If you did not request this login OTP, please ignore this email.'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )

        response_data = {
            'email_masked': _mask_email(user.email),
            'expires_in_minutes': 10,
            'role': user.role,
        }
        if settings.DEBUG and settings.EMAIL_BACKEND.endswith('console.EmailBackend'):
            response_data['dev_otp'] = otp

        return success_response(
            data=response_data,
            message=f'Login OTP sent to {_mask_email(user.email)}.',
        )


class LoginOTPVerifyView(APIView):
    """Verify email login OTP and immediately issue JWT tokens to open the account."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

    @swagger_auto_schema(
        operation_summary='Verify Login OTP & Open Account',
        request_body=LoginOTPVerifySerializer,
        tags=['Authentication'],
    )
    def post(self, request):
        serializer = LoginOTPVerifySerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Invalid OTP input.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data['email']
        otp = serializer.validated_data['otp']
        user = _find_active_user(email)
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

        record.is_verified = True
        record.is_used = True
        record.save(update_fields=['is_verified', 'is_used'])
        if user.failed_login_attempts or user.locked_until is not None:
            user.failed_login_attempts = 0
            user.locked_until = None
            user.save(update_fields=['failed_login_attempts', 'locked_until'])

        refresh = RefreshToken.for_user(user)
        log_audit(
            user=user,
            action=AuditAction.LOGIN,
            entity_type='user',
            entity_id=user.id,
            after={'method': 'email_otp'},
            request=request,
        )

        return success_response(
            data={
                'access_token': str(refresh.access_token),
                'refresh_token': str(refresh),
                'user': UserSerializer(user).data,
                'role': user.role,
            },
            message='OTP verified. Signed in successfully.',
        )
