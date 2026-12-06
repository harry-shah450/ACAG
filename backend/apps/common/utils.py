from datetime import timezone as dt_timezone
import json
from django.core.serializers.json import DjangoJSONEncoder
from django.utils import timezone
from apps.common.models import AuditLog


def format_local_dt(dt, fmt='%Y-%m-%d %I:%M %p'):
    """Convert a datetime to configured local TIME_ZONE (Asia/Karachi) and format it."""
    if not dt:
        return ''
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, dt_timezone.utc)
    return timezone.localtime(dt).strftime(fmt)


def _to_json_safe(payload):
    if payload is None:
        return None
    return json.loads(json.dumps(payload, cls=DjangoJSONEncoder))


def get_client_ip(request):
    """Extract client IP address from request headers."""
    if request is None:
        return None
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def get_user_agent(request):
    """Extract user agent string from request."""
    if request is None:
        return ''
    return request.META.get('HTTP_USER_AGENT', '')[:500]


def log_audit(user, action, entity_type, entity_id=None, before=None, after=None, request=None):
    """Create an audit log entry."""
    AuditLog.objects.create(
        user=user,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before_json=_to_json_safe(before),
        after_json=_to_json_safe(after),
        ip_address=get_client_ip(request),
        user_agent=get_user_agent(request),
    )
