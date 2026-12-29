import hashlib
import json

from django.apps import apps as django_apps
from django.core import serializers
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.common.enums import AuditAction, NotificationPriority, NotificationType, UserRole
from apps.common.models import AuditLog, Notification, SystemSettings
from apps.common.responses import error_response, success_response
from apps.common.utils import format_local_dt, log_audit


def create_portal_notification(
    notif_type=NotificationType.INSPECTION_SCHEDULED,
    title='',
    body='',
    project=None,
    priority=NotificationPriority.MEDIUM,
    user=None,
):
    """Create a notification record for portal admins (and specific user if passed)."""
    try:
        from django.contrib.auth import get_user_model
        User = get_user_model()
        target_users = []
        if user is not None:
            target_users.append(user)
        else:
            admins = list(User.objects.filter(Q(role=UserRole.ADMIN) | Q(is_superuser=True), is_active=True)[:5])
            target_users.extend(admins)
        created = []
        for target in target_users:
            created.append(
                Notification.objects.create(
                    user=target,
                    type=notif_type,
                    title=title[:255],
                    body=body,
                    related_project=project,
                    priority=priority,
                )
            )
        return created
    except Exception:
        return []


def _format_notification(n):
    return {
        'id': n.id,
        'type': n.type,
        'title': n.title,
        'description': n.body,
        'body': n.body,
        'house_id': n.related_project.case_id if n.related_project else None,
        'project_id': n.related_project_id,
        'priority': n.priority,
        'unread': not n.is_read,
        'is_read': n.is_read,
        'created_at': timezone.localtime(n.created_at).isoformat() if n.created_at else '',
        'time': format_local_dt(n.created_at, '%Y-%m-%d %I:%M %p'),
    }


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == UserRole.ADMIN or user.is_superuser:
            qs = Notification.objects.select_related('related_project').filter(
                Q(user=user) | Q(user__role=UserRole.ADMIN) | Q(user__is_superuser=True)
            ).order_by('-created_at')
        else:
            qs = Notification.objects.select_related('related_project').filter(user=user).order_by('-created_at')

        # Deduplicate identical title+body+project bursts if multiple admin rows exist
        seen = set()
        results = []
        for n in qs[:100]:
            dedup_key = (n.title, n.body, n.related_project_id, format_local_dt(n.created_at, '%Y-%m-%d %H:%M'))
            if dedup_key in seen:
                continue
            seen.add(dedup_key)
            results.append(_format_notification(n))

        return success_response(data={'results': results, 'count': len(results)})


class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        notif = get_object_or_404(Notification, pk=id)
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read'])
        return success_response(data=_format_notification(notif), message='Notification marked as read.')


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role == UserRole.ADMIN or user.is_superuser:
            Notification.objects.filter(
                Q(user=user) | Q(user__role=UserRole.ADMIN) | Q(user__is_superuser=True),
                is_read=False,
            ).update(is_read=True)
        else:
            Notification.objects.filter(user=user, is_read=False).update(is_read=True)
        return success_response(message='All notifications marked as read.')


def _classify_audit_log(log):
    etype = (log.entity_type or '').lower()
    if etype == 'suspicious_activity':
        return 'suspicious_activity', 'Suspicious'
    if etype == 'security_lockout':
        return 'security_lockout', 'Locked'
    if etype == 'failed_login':
        return 'failed_login', 'Failed'
    if log.action == AuditAction.LOGIN and etype == 'user':
        return 'login', 'Success'
    if log.action == AuditAction.LOGOUT and etype == 'user':
        return 'logout', 'Success'
    return 'data_change', 'Recorded'


class AuditLogListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not (user.role == UserRole.ADMIN or user.is_superuser):
            return error_response(
                code='PERMISSION_DENIED',
                message='Only administrators can view audit logs.',
                status_code=403,
            )

        category_filter = (request.query_params.get('category') or 'all').strip().lower()
        base_logs = list(AuditLog.objects.select_related('user').order_by('-created_at')[:250])

        summary = {
            'total': len(base_logs),
            'logins': 0,
            'failed_logins': 0,
            'lockouts': 0,
            'suspicious_events': 0,
            'unique_ips': len({log.ip_address for log in base_logs if log.ip_address}),
        }

        results = []
        for log in base_logs:
            category, status_label = _classify_audit_log(log)
            if category == 'login':
                summary['logins'] += 1
            elif category == 'failed_login':
                summary['failed_logins'] += 1
            elif category == 'security_lockout':
                summary['lockouts'] += 1
            elif category == 'suspicious_activity':
                summary['suspicious_events'] += 1

            if category_filter not in ('all', '') and category != category_filter:
                if not (category_filter == 'failed' and category in ('failed_login', 'security_lockout')):
                    continue

            actor = (
                (log.user.get_full_name() or log.user.username)
                if log.user
                else (
                    str(log.after_json.get('identifier'))
                    if isinstance(log.after_json, dict) and log.after_json.get('identifier')
                    else 'System'
                )
            )
            target_ref = ''
            if isinstance(log.after_json, dict) and log.after_json.get('case_id'):
                target_ref = str(log.after_json['case_id'])
            elif isinstance(log.after_json, dict) and log.after_json.get('incident_code'):
                target_ref = str(log.after_json['incident_code'])
            elif isinstance(log.after_json, dict) and log.after_json.get('event'):
                target_ref = str(log.after_json['event'])
            elif log.entity_id is not None:
                target_ref = f'{log.entity_type} #{log.entity_id}'
            else:
                target_ref = log.entity_type

            details_text = ''
            if isinstance(log.after_json, dict):
                if log.after_json.get('event'):
                    details_text = str(log.after_json.get('event')).replace('_', ' ')
                elif log.after_json.get('reason'):
                    details_text = str(log.after_json.get('reason'))
                elif log.after_json.get('new_ip_detected'):
                    details_text = 'New IP Login'

            results.append({
                'id': log.id,
                'user': actor,
                'action': log.action,
                'module': log.entity_type.replace('_', ' ').title(),
                'category': category,
                'houseId': target_ref,
                'ipAddress': log.ip_address or '—',
                'userAgent': log.user_agent or '',
                'details': details_text,
                'timestamp': format_local_dt(log.created_at, '%Y-%m-%d %I:%M:%S %p'),
                'status': status_label,
            })

        return success_response(data={'results': results[:150], 'count': len(results[:150]), 'summary': summary})


def _serialize_system_settings(cfg):
    return {
        'session_timeout_minutes': int(cfg.session_timeout_minutes or 60),
        'max_failed_login_attempts': int(cfg.max_failed_login_attempts or 5),
        'email_on_critical_safety_hazard': bool(cfg.email_on_critical_safety_hazard),
        'milestone_and_handover_updates': bool(cfg.milestone_and_handover_updates),
        'updated_at': cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


class SystemSettingsView(APIView):
    """Retrieve and update singleton security policy & notification trigger preferences."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        cfg = SystemSettings.get_solo()
        return success_response(data=_serialize_system_settings(cfg))

    def patch(self, request):
        user = request.user
        if not (user.role == UserRole.ADMIN or user.is_superuser):
            return error_response(
                code='PERMISSION_DENIED',
                message='Only administrators can update system settings.',
                status_code=403,
            )

        cfg = SystemSettings.get_solo()
        before = _serialize_system_settings(cfg)
        errors = {}

        if 'session_timeout_minutes' in request.data:
            try:
                timeout_val = int(request.data.get('session_timeout_minutes'))
                if timeout_val < 1 or timeout_val > 1440:
                    errors['session_timeout_minutes'] = 'Session Inactivity Timeout must be between 1 and 1440 minutes.'
                else:
                    cfg.session_timeout_minutes = timeout_val
            except (TypeError, ValueError):
                errors['session_timeout_minutes'] = 'Session Inactivity Timeout must be a valid whole number.'

        if 'max_failed_login_attempts' in request.data:
            try:
                max_val = int(request.data.get('max_failed_login_attempts'))
                if max_val < 1 or max_val > 20:
                    errors['max_failed_login_attempts'] = 'Max Failed Login Attempts must be between 1 and 20.'
                else:
                    cfg.max_failed_login_attempts = max_val
            except (TypeError, ValueError):
                errors['max_failed_login_attempts'] = 'Max Failed Login Attempts must be a valid whole number.'

        if 'email_on_critical_safety_hazard' in request.data:
            cfg.email_on_critical_safety_hazard = bool(request.data.get('email_on_critical_safety_hazard'))

        if 'milestone_and_handover_updates' in request.data:
            cfg.milestone_and_handover_updates = bool(request.data.get('milestone_and_handover_updates'))

        if errors:
            return error_response(
                code='VALIDATION_ERROR',
                message='Please fix invalid settings values.',
                details=errors,
                status_code=400,
            )

        cfg.updated_by = user
        cfg.save()

        after = _serialize_system_settings(cfg)
        log_audit(
            user=user,
            action=AuditAction.UPDATE,
            entity_type='system_settings',
            entity_id=cfg.id,
            before=before,
            after=after,
            request=request,
        )
        return success_response(
            data=after,
            message='System settings updated successfully.',
        )

    def put(self, request):
        return self.patch(request)


SAFE_BACKUP_MODELS = (
    'common.division',
    'common.systemsettings',
    'common.notification',
    'accounts.juniorengineer',
    'projects.project',
    'projects.projectmilestone',
    'projects.visit',
    'projects.photo',
    'compliance.hsecheck',
    'compliance.esscheck',
    'compliance.safetyincident',
    'compliance.essinspection',
    'review.airesult',
    'review.review',
    'handover.handover',
    'reports.report',
)


def _compute_backup_checksum(records):
    canonical = json.dumps(records, sort_keys=True, separators=(',', ':'), ensure_ascii=True)
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


class DatabaseBackupExportView(APIView):
    """Export an integrity-checksummed JSON backup of core portal records (Admin-only)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not (user.role == UserRole.ADMIN or user.is_superuser):
            return error_response(
                code='PERMISSION_DENIED',
                message='Only administrators can export database backups.',
                status_code=403,
            )

        records = []
        model_counts = {}
        for model_label in SAFE_BACKUP_MODELS:
            app_label, model_name = model_label.split('.', 1)
            try:
                model_cls = django_apps.get_model(app_label, model_name)
            except LookupError:
                continue
            qs = model_cls.objects.all().order_by('pk')
            serialized = json.loads(serializers.serialize('json', qs))
            model_counts[model_label] = len(serialized)
            records.extend(serialized)

        checksum = _compute_backup_checksum(records)
        bundle = {
            'format': 'vigilant-site-acag-backup-v1',
            'exported_at': timezone.localtime(timezone.now()).isoformat(),
            'exported_by': user.email or user.username,
            'sha256_checksum': checksum,
            'total_records': len(records),
            'model_counts': model_counts,
            'records': records,
        }

        log_audit(
            user=user,
            action=AuditAction.CREATE,
            entity_type='database_backup',
            entity_id=None,
            after={
                'total_records': len(records),
                'sha256_checksum': checksum[:16],
            },
            request=request,
        )

        if request.query_params.get('download') == '1':
            stamp = timezone.localtime(timezone.now()).strftime('%Y%m%d_%H%M%S')
            resp = HttpResponse(
                json.dumps(bundle, indent=2),
                content_type='application/json; charset=utf-8',
            )
            resp['Content-Disposition'] = f'attachment; filename="acag_secure_backup_{stamp}.json"'
            resp['X-Backup-SHA256'] = checksum
            return resp

        return success_response(data=bundle, message='Verified database backup generated.')


class DatabaseBackupRestoreView(APIView):
    """Verify integrity checksum and perform dry-run or transactional data recovery (Admin-only)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if not (user.role == UserRole.ADMIN or user.is_superuser):
            return error_response(
                code='PERMISSION_DENIED',
                message='Only administrators can verify or recover backups.',
                status_code=403,
            )

        payload = request.data if isinstance(request.data, dict) else {}
        backup_obj = payload.get('backup') if isinstance(payload.get('backup'), dict) else payload
        dry_run = bool(payload.get('dry_run', True))

        records = backup_obj.get('records')
        provided_checksum = (backup_obj.get('sha256_checksum') or '').strip().lower()
        if not isinstance(records, list) or not provided_checksum:
            return error_response(
                code='INVALID_BACKUP',
                message='Backup payload must contain "records" and "sha256_checksum".',
                status_code=400,
            )

        expected_checksum = _compute_backup_checksum(records)
        if provided_checksum != expected_checksum:
            return error_response(
                code='CHECKSUM_MISMATCH',
                message='Backup integrity verification failed: SHA-256 checksum mismatch (file may be altered).',
                status_code=400,
            )

        allowed_set = set(SAFE_BACKUP_MODELS)
        disallowed = sorted({
            str(r.get('model') or '').lower()
            for r in records
            if not isinstance(r, dict) or str(r.get('model') or '').lower() not in allowed_set
        })
        if disallowed:
            return error_response(
                code='DISALLOWED_MODELS',
                message=f'Backup contains unsupported or restricted models: {", ".join(disallowed[:5])}',
                status_code=400,
            )

        model_counts = {}
        for r in records:
            m = str(r.get('model') or '').lower()
            model_counts[m] = model_counts.get(m, 0) + 1

        if dry_run:
            return success_response(
                data={
                    'verified': True,
                    'dry_run': True,
                    'sha256_checksum': expected_checksum,
                    'total_records': len(records),
                    'model_counts': model_counts,
                },
                message='Backup SHA-256 checksum and schema verified cleanly (dry run).',
            )

        restored_count = 0
        try:
            with transaction.atomic():
                raw_json = json.dumps(records)
                for obj in serializers.deserialize('json', raw_json):
                    obj.save()
                    restored_count += 1
        except Exception as exc:
            return error_response(
                code='RESTORE_FAILED',
                message=f'Backup recovery failed cleanly without partial writes: {exc}',
                status_code=400,
            )

        log_audit(
            user=user,
            action=AuditAction.UPDATE,
            entity_type='database_recovery',
            entity_id=None,
            after={
                'restored_records': restored_count,
                'sha256_checksum': expected_checksum[:16],
            },
            request=request,
        )
        return success_response(
            data={
                'verified': True,
                'dry_run': False,
                'restored_records': restored_count,
                'sha256_checksum': expected_checksum,
            },
            message=f'Successfully recovered {restored_count} record(s) from verified backup.',
        )
