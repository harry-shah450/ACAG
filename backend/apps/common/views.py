from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.common.enums import AuditAction, NotificationPriority, NotificationType, UserRole
from apps.common.models import AuditLog, Notification
from apps.common.permissions import _sub_admin_has_any_page
from apps.common.responses import error_response, success_response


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
        'created_at': n.created_at.isoformat() if n.created_at else '',
        'time': n.created_at.strftime('%Y-%m-%d %H:%M') if n.created_at else '',
    }


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role in (UserRole.ADMIN, UserRole.SUB_ADMIN) or user.is_superuser:
            qs = Notification.objects.select_related('related_project').filter(
                Q(user=user) | Q(user__role=UserRole.ADMIN) | Q(user__is_superuser=True)
            ).order_by('-created_at')
        else:
            qs = Notification.objects.select_related('related_project').filter(user=user).order_by('-created_at')

        # Deduplicate identical title+body+project bursts if multiple admin rows exist
        seen = set()
        results = []
        for n in qs[:100]:
            dedup_key = (n.title, n.body, n.related_project_id, n.created_at.strftime('%Y-%m-%d %H:%M') if n.created_at else '')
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
        if user.role in (UserRole.ADMIN, UserRole.SUB_ADMIN) or user.is_superuser:
            Notification.objects.filter(
                Q(user=user) | Q(user__role=UserRole.ADMIN) | Q(user__is_superuser=True),
                is_read=False,
            ).update(is_read=True)
        else:
            Notification.objects.filter(user=user, is_read=False).update(is_read=True)
        return success_response(message='All notifications marked as read.')


class AuditLogListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not (
            user.role == UserRole.ADMIN
            or user.is_superuser
            or _sub_admin_has_any_page(user, {'settings'})
        ):
            return error_response(
                code='PERMISSION_DENIED',
                message='Only administrators can view audit logs.',
                status_code=403,
            )

        logs = AuditLog.objects.select_related('user').order_by('-created_at')[:100]
        results = []
        for log in logs:
            actor = (
                (log.user.get_full_name() or log.user.username)
                if log.user
                else 'System'
            )
            target_ref = ''
            if isinstance(log.after_json, dict) and log.after_json.get('case_id'):
                target_ref = str(log.after_json['case_id'])
            elif isinstance(log.after_json, dict) and log.after_json.get('incident_code'):
                target_ref = str(log.after_json['incident_code'])
            elif log.entity_id is not None:
                target_ref = f'{log.entity_type} #{log.entity_id}'
            else:
                target_ref = log.entity_type

            results.append({
                'id': log.id,
                'user': actor,
                'action': log.action,
                'module': log.entity_type.replace('_', ' ').title(),
                'houseId': target_ref,
                'timestamp': log.created_at.strftime('%Y-%m-%d %H:%M:%S') if log.created_at else '',
                'status': 'Recorded',
            })
        return success_response(data={'results': results, 'count': len(results)})
