import hashlib
import html
import json
import logging
import os
import re
import urllib.error
import urllib.request

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import EmailMultiAlternatives
from django.db.models import Q
from rest_framework import serializers

try:
    import requests as _requests
    from requests.adapters import HTTPAdapter as _HTTPAdapter
except ImportError:  # pragma: no cover - optional in minimal test images
    _requests = None
    _HTTPAdapter = None

_SUPABASE_HTTP_SESSION = None


def _get_supabase_session():
    global _SUPABASE_HTTP_SESSION
    if _SUPABASE_HTTP_SESSION is None and _requests is not None:
        session = _requests.Session()
        if _HTTPAdapter is not None:
            adapter = _HTTPAdapter(pool_connections=10, pool_maxsize=10)
            session.mount('https://', adapter)
            session.mount('http://', adapter)
        _SUPABASE_HTTP_SESSION = session
    return _SUPABASE_HTTP_SESSION

from apps.common.enums import UserRole

logger = logging.getLogger(__name__)
User = get_user_model()


def normalize_email(value):
    return (value or '').strip().lower()


def validate_real_email_value(value):
    clean = normalize_email(value)
    if not clean:
        raise serializers.ValidationError('A valid email address is required.')
    serializers.EmailField().run_validation(clean)
    if '..' in clean or not re.fullmatch(r'[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}', clean):
        raise serializers.ValidationError(
            'Please enter a valid deliverable email address (e.g. name@gmail.com).'
        )
    domain = clean.split('@', 1)[1]
    if domain in ('localhost', 'example.invalid', 'invalid', 'test.local'):
        raise serializers.ValidationError(
            'Please enter a real deliverable email domain (e.g. gmail.com).'
        )
    return clean


def validate_strong_password_value(value):
    pwd = value or ''
    if len(pwd) < 8:
        raise serializers.ValidationError('Password must be at least 8 characters long.')
    if not re.search(r'[A-Z]', pwd) or not re.search(r'\d', pwd) or not re.search(r'[^A-Za-z0-9]', pwd):
        raise serializers.ValidationError(
            'Password must be at least 8 characters and contain 1 uppercase letter, 1 digit, and 1 special character.'
        )
    return pwd


def validate_pak_phone_value(value, required=False):
    clean = (value or '').strip()
    if not clean:
        if required:
            raise serializers.ValidationError('Phone number is required.')
        return ''
    if not re.fullmatch(r'\+92\d{10}', clean):
        raise serializers.ValidationError(
            'Phone number must start with +92 followed by exactly 10 digits (e.g. +923001234567).'
        )
    return clean


def compute_cnic_hash(cnic):
    clean = (cnic or '').strip()
    if not clean:
        return ''
    return hashlib.sha256(clean.encode()).hexdigest()


def normalize_cnic_value(cnic):
    """Return CNIC formatted as XXXXX-XXXXXXX-X when 13 digits are present."""
    clean = (cnic or '').strip()
    if not clean:
        return ''
    digits = re.sub(r'\D', '', clean)
    if len(digits) == 13:
        return f'{digits[:5]}-{digits[5:12]}-{digits[12]}'
    return clean


def is_cnic_registered(cnic, exclude_user_id=None, exclude_project_id=None, exclude_engineer_id=None):
    """Check whether a CNIC already exists across Projects, Users, or Engineers."""
    formatted = normalize_cnic_value(cnic)
    digits = re.sub(r'\D', '', formatted)
    if len(digits) != 13:
        return False

    from apps.accounts.models import JuniorEngineer
    from apps.projects.models import Project

    candidates = list({formatted, digits})
    hashes = list({h for h in (compute_cnic_hash(formatted), compute_cnic_hash(digits)) if h})

    proj_qs = Project.objects.filter(Q(owner_cnic__in=candidates) | Q(owner_cnic_hash__in=hashes))
    if exclude_project_id is not None:
        proj_qs = proj_qs.exclude(pk=exclude_project_id)
    if proj_qs.exists():
        return True

    user_qs = User.objects.filter(cnic_hash__in=hashes)
    if exclude_user_id is not None:
        user_qs = user_qs.exclude(pk=exclude_user_id)
    if user_qs.exists():
        return True

    eng_qs = JuniorEngineer.objects.filter(cnic__in=candidates)
    if exclude_engineer_id is not None:
        eng_qs = eng_qs.exclude(pk=exclude_engineer_id)
    return eng_qs.exists()


def is_phone_registered(phone, exclude_user_id=None, exclude_project_id=None, exclude_engineer_id=None):
    """Check whether a contact phone already exists across Projects, Users, or Engineers."""
    clean = (phone or '').strip()
    if not clean:
        return False

    from apps.accounts.models import JuniorEngineer
    from apps.projects.models import Project

    proj_qs = Project.objects.filter(owner_phone=clean)
    if exclude_project_id is not None:
        proj_qs = proj_qs.exclude(pk=exclude_project_id)
    if proj_qs.exists():
        return True

    user_qs = User.objects.filter(phone=clean)
    if exclude_user_id is not None:
        user_qs = user_qs.exclude(pk=exclude_user_id)
    if user_qs.exists():
        return True

    eng_qs = JuniorEngineer.objects.filter(phone=clean)
    if exclude_engineer_id is not None:
        eng_qs = eng_qs.exclude(pk=exclude_engineer_id)
    return eng_qs.exists()


def derive_unique_username(email, fallback_prefix='user'):
    local = (email or '').split('@')[0].strip().lower()
    base = re.sub(r'[^a-z0-9._-]+', '_', local).strip('_.-') or fallback_prefix
    base = base[:120]
    candidate = base
    suffix = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f'{base[:110]}_{suffix}'
        suffix += 1
    return candidate


def split_full_name(full_name, fallback=''):
    parts = (full_name or '').strip().split(None, 1)
    first_name = parts[0] if parts else fallback
    last_name = parts[1] if len(parts) > 1 else ''
    return first_name[:150], last_name[:150]


def create_linked_mobile_user(
    *,
    role,
    email,
    password,
    full_name='',
    phone='',
    cnic='',
    division='',
    district='',
    is_active=True,
    must_change_password=None,
    employee_code='',
):
    """Create a Django User account (and EngineerProfile when FIELD_ENGINEER) linked to mobile credentials."""
    from apps.accounts.models import EngineerProfile

    clean_email = validate_real_email_value(email)
    if User.objects.filter(email__iexact=clean_email).exists():
        raise serializers.ValidationError({'email': 'An account with this email already exists.'})

    validate_strong_password_value(password)

    prefix = 'eng' if role == UserRole.FIELD_ENGINEER else 'owner'
    username = derive_unique_username(clean_email, fallback_prefix=prefix)
    first_name, last_name = split_full_name(full_name, fallback=username)
    cnic_hash = compute_cnic_hash(cnic)
    if must_change_password is None:
        must_change_password = False

    user = User(
        username=username,
        email=clean_email,
        first_name=first_name,
        last_name=last_name,
        role=role,
        phone=(phone or '').strip(),
        cnic_hash=cnic_hash,
        division=(division or '').strip(),
        district=(district or '').strip(),
        is_active=bool(is_active),
        must_change_password=bool(must_change_password),
    )
    user.set_password(password)
    user.save()

    if role == UserRole.FIELD_ENGINEER:
        EngineerProfile.objects.create(
            user=user,
            employee_code=employee_code or f'EMG-{user.id:04d}',
            assigned_division=(division or 'Lahore').strip(),
            assigned_districts=[district.strip()] if district and district.strip() else [],
        )

    return user


def send_mobile_credentials_email(
    *,
    role,
    email,
    password,
    full_name='',
    division='',
    district='',
    case_id='',
    employee_code='',
):
    """Send a professional welcome email with assigned login credentials for the ACAG Mobile App."""
    clean_email = normalize_email(email)
    if not clean_email or not password:
        return False

    is_engineer = role == UserRole.FIELD_ENGINEER
    role_title = 'Field Engineer' if is_engineer else 'House Owner (Beneficiary)'
    recipient_name = (full_name or '').strip() or ('Engineer' if is_engineer else 'Beneficiary')
    location_label = ', '.join(p for p in [(district or '').strip(), (division or '').strip()] if p)

    ref_line_text = ''
    ref_row_html = ''
    if is_engineer and employee_code:
        ref_line_text = f'Employee ID: {employee_code}\n'
        ref_row_html = (
            f'<tr>'
            f'<td style="padding:8px 0;color:#475569;font-size:13px;font-weight:600;width:155px;">Employee ID</td>'
            f'<td style="padding:8px 0;color:#0F172A;font-size:13px;font-weight:700;font-family:monospace;">{html.escape(employee_code)}</td>'
            f'</tr>'
        )
    elif case_id:
        ref_line_text = f'House / Case ID: {case_id}\n'
        ref_row_html = (
            f'<tr>'
            f'<td style="padding:8px 0;color:#475569;font-size:13px;font-weight:600;width:155px;">House / Case ID</td>'
            f'<td style="padding:8px 0;color:#064E3B;font-size:13px;font-weight:700;font-family:monospace;">{html.escape(case_id)}</td>'
            f'</tr>'
        )

    loc_line_text = f'Assigned Location: {location_label}\n' if location_label else ''
    loc_row_html = (
        f'<tr>'
        f'<td style="padding:8px 0;color:#475569;font-size:13px;font-weight:600;width:155px;">Region / District</td>'
        f'<td style="padding:8px 0;color:#0F172A;font-size:13px;font-weight:600;">{html.escape(location_label)}</td>'
        f'</tr>'
        if location_label
        else ''
    )

    subject = (
        'Apni Chhat Apna Ghar (ACAG) — Your Field Engineer Mobile App Account'
        if is_engineer
        else 'Apni Chhat Apna Ghar (ACAG) — Your Beneficiary Mobile App Account'
    )

    text_body = (
        f'Assalam-o-Alaikum {recipient_name},\n\n'
        f'Your official {role_title} account has been registered on the Apni Chhat Apna Ghar (ACAG) '
        f'Construction Monitoring & Quality Portal — Government of Punjab.\n\n'
        f'--- Account Details & Login Credentials ---\n'
        f'{ref_line_text}'
        f'{loc_line_text}'
        f'Email Address: {clean_email}\n'
        f'Password: {password}\n\n'
        f'How to Sign In:\n'
        f'Open the ACAG Mobile App and enter the email address and password above to access your account directly.\n\n'
        f'For account security, please keep these credentials confidential. '
        f'If you ever need to update your password, you may use the Forgot Password option inside the app.\n\n'
        f'Regards,\n'
        f'ACAG Portal Administration\n'
        f'Housing, Urban Development & Public Health Engineering Department\n'
        f'Government of Punjab'
    )

    safe_name = html.escape(recipient_name)
    safe_role = html.escape(role_title)
    safe_email = html.escape(clean_email)
    safe_pwd = html.escape(password)

    html_body = f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;background-color:#F1F5F9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border-radius:10px;overflow:hidden;border:1px solid #CBD5E1;">
          <tr>
            <td style="background-color:#064E3B;padding:22px 28px;border-bottom:3px solid #FBBF24;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#FBBF24;">
                Government of Punjab &bull; Official Housing Program
              </div>
              <div style="font-size:20px;font-weight:800;color:#FFFFFF;margin-top:4px;">
                Apni Chhat Apna Ghar (ACAG)
              </div>
              <div style="font-size:12px;color:#D1FAE5;margin-top:2px;">
                Construction Monitoring &amp; Quality Assurance System
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 12px;font-size:15px;font-weight:600;color:#0F172A;">
                Assalam-o-Alaikum {safe_name},
              </p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                Your official <strong>{safe_role}</strong> account has been created on the
                <strong>Apni Chhat Apna Ghar (ACAG)</strong> system. You can now use the credentials below to
                sign in directly to the <strong>ACAG Mobile App</strong>.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;padding:16px 20px;margin-bottom:20px;">
                <tr>
                  <td>
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#064E3B;margin-bottom:8px;">
                      Mobile App Login Credentials
                    </div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      {ref_row_html}
                      {loc_row_html}
                      <tr>
                        <td style="padding:8px 0;color:#475569;font-size:13px;font-weight:600;width:155px;border-top:1px solid #D1FAE5;">Registered Email</td>
                        <td style="padding:8px 0;color:#0F172A;font-size:13px;font-weight:700;border-top:1px solid #D1FAE5;">{safe_email}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#475569;font-size:13px;font-weight:600;width:155px;border-top:1px solid #D1FAE5;">Account Password</td>
                        <td style="padding:8px 0;color:#064E3B;font-size:14px;font-weight:800;font-family:monospace;border-top:1px solid #D1FAE5;">{safe_pwd}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#334155;">
                <strong>Getting Started:</strong> Open the <strong>ACAG Mobile App</strong> on your phone and enter
                your registered email and password above &mdash; your dashboard will open immediately.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
                Please keep your login details private. You can update your password at any time using the
                <em>Forgot Password</em> option in the mobile app.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAFC;padding:16px 28px;border-top:1px solid #E2E8F0;font-size:11px;line-height:1.5;color:#64748B;">
              <strong style="color:#0F172A;">ACAG Portal Administration</strong><br/>
              Housing, Urban Development &amp; Public Health Engineering Department &bull; Government of Punjab
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    try:
        from_addr = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@acag.punjab.gov.pk')
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=from_addr,
            to=[clean_email],
        )
        msg.attach_alternative(html_body, 'text/html')
        msg.send(fail_silently=False)
        return True
    except Exception as exc:
        logger.warning('Welcome credentials email failed cleanly for %s: %s', clean_email, exc)
        return False


def get_mobile_supabase_credentials():
    """Return (url, service_role_key) for the Flutter app Supabase project, or (None, None)."""
    supabase_url = (os.environ.get('MOBILE_SUPABASE_URL') or os.environ.get('SUPABASE_URL') or '').strip()
    service_key = (
        os.environ.get('MOBILE_SUPABASE_SERVICE_ROLE_KEY')
        or os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
        or ''
    ).strip()
    if not supabase_url or not service_key:
        return None, None
    return supabase_url, service_key


def is_mobile_supabase_configured():
    url, key = get_mobile_supabase_credentials()
    return bool(url and key)


def _supabase_request(url, service_key, method, path, payload=None, prefer=None):
    full_url = f'{url.rstrip("/")}{path}'
    headers = {
        'apikey': service_key,
        'Authorization': f'Bearer {service_key}',
        'Content-Type': 'application/json',
        'Prefer': prefer or 'return=representation',
    }
    session = _get_supabase_session()
    if session is not None:
        resp = session.request(
            method=method,
            url=full_url,
            data=json.dumps(payload).encode('utf-8') if payload is not None else None,
            headers=headers,
            timeout=8,
        )
        if resp.status_code >= 400:
            exc = urllib.error.HTTPError(
                full_url,
                resp.status_code,
                resp.reason or 'HTTP Error',
                resp.headers,
                None,
            )
            exc.supabase_body = resp.text  # type: ignore[attr-defined]
            raise exc
        raw = resp.text
        return json.loads(raw) if raw else None

    req = urllib.request.Request(
        url=full_url,
        method=method,
        data=json.dumps(payload).encode('utf-8') if payload is not None else None,
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read().decode('utf-8')
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        body = ''
        try:
            body = exc.read().decode('utf-8', errors='replace')
        except Exception:
            body = ''
        exc.supabase_body = body  # type: ignore[attr-defined]
        raise


def _eq_filter(value):
    from urllib.parse import quote

    return quote(str(value or '').strip(), safe='')


def _first_row(result):
    if isinstance(result, list) and result:
        return result[0]
    if isinstance(result, dict):
        return result
    return None


def _iso_date(value):
    if value is None or value == '':
        return None
    if hasattr(value, 'isoformat'):
        return value.isoformat()
    return str(value)


def _map_project_status(status, progress_pct=0):
    raw = (status or '').strip().lower()
    if raw in ('completed', 'complete', 'handed_over', 'handover'):
        return 'completed'
    if raw in ('overdue',):
        return 'overdue'
    if raw in ('pending', 'registered', 'not_started'):
        return 'pending'
    if progress_pct is not None and float(progress_pct or 0) >= 100:
        return 'completed'
    if raw in ('in_progress', 'in progress', 'active', 'under_construction'):
        return 'in_progress'
    return 'in_progress' if float(progress_pct or 0) > 0 else 'pending'


def _find_profile_by_email(supabase_url, service_key, email):
    clean = normalize_email(email)
    if not clean:
        return None
    rows = _supabase_request(
        supabase_url,
        service_key,
        'GET',
        f'/rest/v1/profiles?email=eq.{_eq_filter(clean)}&select=id,email,role&limit=1',
    )
    return _first_row(rows)


def _find_profile_by_id(supabase_url, service_key, profile_id):
    pid = str(profile_id or '').strip()
    if not pid:
        return None
    rows = _supabase_request(
        supabase_url,
        service_key,
        'GET',
        f'/rest/v1/profiles?id=eq.{_eq_filter(pid)}&select=id,email,role&limit=1',
    )
    return _first_row(rows)


def _find_auth_user_id_by_email(supabase_url, service_key, email):
    clean = normalize_email(email)
    if not clean:
        return None
    try:
        result = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/auth/v1/admin/users?page=1&per_page=200&email={_eq_filter(clean)}',
        )
        users = (result or {}).get('users') if isinstance(result, dict) else result
        if isinstance(users, list):
            for user in users:
                if normalize_email(user.get('email')) == clean:
                    return user.get('id')
            if len(users) == 1:
                return users[0].get('id')
    except Exception as exc:
        logger.warning('Supabase auth user lookup failed for %s: %s', clean, exc)
    return None


def _ensure_supabase_auth_user(
    supabase_url,
    service_key,
    *,
    email,
    password,
    full_name='',
    mobile_role='owner',
    previous_email='',
    is_active=True,
):
    """Create or resolve Auth user. Supports email rename and password/ban updates."""
    clean_email = normalize_email(email)
    clean_prev = normalize_email(previous_email)
    metadata = {
        'full_name': full_name or '',
        'role': mobile_role,
    }

    # Handle email rename in place so existing project/visit/stage UUID links stay intact.
    if clean_prev and clean_prev != clean_email:
        prev_profile = _find_profile_by_email(supabase_url, service_key, clean_prev)
        prev_uid = (prev_profile or {}).get('id') or _find_auth_user_id_by_email(
            supabase_url, service_key, clean_prev
        )
        if prev_uid:
            rename_payload = {
                'email': clean_email,
                'email_confirm': True,
                'user_metadata': metadata,
            }
            if password:
                rename_payload['password'] = password
            if not is_active:
                rename_payload['ban_duration'] = '876000h'
            try:
                _supabase_request(
                    supabase_url,
                    service_key,
                    'PUT',
                    f'/auth/v1/admin/users/{prev_uid}',
                    rename_payload,
                )
                return prev_uid
            except urllib.error.HTTPError as exc:
                body = getattr(exc, 'supabase_body', '') or ''
                logger.warning(
                    'Supabase auth email rename (%s -> %s) failed (%s): %s',
                    clean_prev,
                    clean_email,
                    exc.code,
                    body[:300],
                )

    user_id = None
    if password:
        create_payload = {
            'email': clean_email,
            'password': password,
            'email_confirm': True,
            'user_metadata': metadata,
        }
        if not is_active:
            create_payload['ban_duration'] = '876000h'
        try:
            created = _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/auth/v1/admin/users',
                create_payload,
            )
            user_id = (created or {}).get('id')
            if user_id:
                return user_id
        except urllib.error.HTTPError as exc:
            body = getattr(exc, 'supabase_body', '') or ''
            logger.warning(
                'Supabase auth create for %s returned %s: %s %s',
                clean_email,
                exc.code,
                exc.reason,
                body[:300],
            )

    profile = _find_profile_by_email(supabase_url, service_key, clean_email)
    if profile and profile.get('id'):
        user_id = profile['id']
    if not user_id:
        user_id = _find_auth_user_id_by_email(supabase_url, service_key, clean_email)

    if user_id and (password or not is_active):
        update_payload = {
            'email_confirm': True,
            'user_metadata': metadata,
        }
        if password:
            update_payload['password'] = password
        if not is_active:
            update_payload['ban_duration'] = '876000h'
        try:
            _supabase_request(
                supabase_url,
                service_key,
                'PUT',
                f'/auth/v1/admin/users/{user_id}',
                update_payload,
            )
        except urllib.error.HTTPError as exc:
            body = getattr(exc, 'supabase_body', '') or ''
            logger.warning(
                'Supabase auth update for %s failed (%s): %s',
                clean_email,
                exc.code,
                body[:300],
            )
    return user_id


def _upsert_profile(
    supabase_url,
    service_key,
    *,
    user_id,
    email,
    full_name='',
    phone='',
    cnic='',
    city='',
    location_text='',
    mobile_role='owner',
    is_active=True,
):
    payload = {
        'id': user_id,
        'email': normalize_email(email),
        'full_name': full_name or '',
        'phone': (phone or '').strip(),
        'cnic': (cnic or '').strip(),
        'role': mobile_role,
        'city': city or '',
        'location_text': location_text or '',
        'is_active': bool(is_active),
    }
    existing = (
        _find_profile_by_email(supabase_url, service_key, email)
        or _find_profile_by_id(supabase_url, service_key, user_id)
    )
    if existing and existing.get('id'):
        profile_id = existing['id']
        patch = {k: v for k, v in payload.items() if k != 'id'}
        _supabase_request(
            supabase_url,
            service_key,
            'PATCH',
            f'/rest/v1/profiles?id=eq.{_eq_filter(profile_id)}',
            patch,
        )
        return profile_id

    try:
        created = _supabase_request(
            supabase_url,
            service_key,
            'POST',
            '/rest/v1/profiles',
            payload,
            prefer='resolution=merge-duplicates,return=representation',
        )
        row = _first_row(created)
        return (row or {}).get('id') or user_id
    except urllib.error.HTTPError:
        # Race / trigger-created profile: patch by id.
        _supabase_request(
            supabase_url,
            service_key,
            'PATCH',
            f'/rest/v1/profiles?id=eq.{_eq_filter(user_id)}',
            {k: v for k, v in payload.items() if k != 'id'},
        )
        return user_id


def _find_project_by_code(supabase_url, service_key, project_code):
    code = (project_code or '').strip()
    if not code:
        return None
    rows = _supabase_request(
        supabase_url,
        service_key,
        'GET',
        f'/rest/v1/projects?project_code=eq.{_eq_filter(code)}&select=id,project_code,assigned_engineer_id,owner_user_id&limit=1',
    )
    return _first_row(rows)


def build_mobile_project_payload(
    *,
    project_code,
    owner_user_id=None,
    assigned_engineer_id=None,
    owner_phone='',
    district='',
    tehsil='',
    address='',
    city='',
    latitude=None,
    longitude=None,
    project_type='',
    status='',
    progress_percent=None,
    current_phase='',
    construction_area_sqft=None,
    plot_size_marla=None,
    start_date=None,
    assigned_date=None,
    estimated_completion=None,
    title='',
):
    """
    Map dashboard house fields onto mobile `projects` columns only.

    Contract (mobile Supabase):
    project_code, title, address, city, owner_user_id, assigned_engineer_id,
    status, current_phase, progress_percent, project_type, plot_size_label,
    construction_area_sqft, start_date, assigned_date, estimated_completion,
    lat, lng, owner_phone, district, tehsil
    """
    progress = float(progress_percent if progress_percent is not None else 0)
    plot_label = None
    if plot_size_marla is not None and plot_size_marla != '':
        try:
            plot_val = float(plot_size_marla)
            plot_label = f'{int(plot_val) if plot_val == int(plot_val) else plot_val} Marla'
        except (TypeError, ValueError):
            plot_label = str(plot_size_marla)

    phase = (current_phase or '').strip()
    if not phase:
        phase = 'Not started' if progress <= 0 else 'In progress'

    payload = {
        'project_code': (project_code or '').strip(),
        'title': (title or '').strip() or f'House #{project_code}',
        'owner_phone': (owner_phone or '').strip(),
        'district': district or '',
        'tehsil': tehsil or '',
        'address': address or '',
        'city': city or district or '',
        'lat': latitude,
        'lng': longitude,
        'project_type': project_type or 'VACANT_PLOT',
        'status': _map_project_status(status, progress),
        'progress_percent': progress,
        'current_phase': phase,
        'construction_area_sqft': construction_area_sqft,
        'plot_size_label': plot_label,
        'start_date': _iso_date(start_date),
        'assigned_date': _iso_date(assigned_date),
        'estimated_completion': _iso_date(estimated_completion),
    }
    if owner_user_id:
        payload['owner_user_id'] = owner_user_id
    if assigned_engineer_id is not None:
        # Explicit None clears assignment when caller wants that; omit only if sentinel unused.
        payload['assigned_engineer_id'] = assigned_engineer_id

    # Drop None values so PATCH does not wipe unknown / optional columns incorrectly.
    return {k: v for k, v in payload.items() if v is not None}


def _upsert_project(supabase_url, service_key, payload):
    project_code = (payload.get('project_code') or '').strip()
    if not project_code:
        return None
    existing = _find_project_by_code(supabase_url, service_key, project_code)
    if existing and existing.get('id'):
        project_id = existing['id']
        patch = {k: v for k, v in payload.items() if k != 'project_code'}
        _supabase_request(
            supabase_url,
            service_key,
            'PATCH',
            f'/rest/v1/projects?id=eq.{_eq_filter(project_id)}',
            patch,
        )
        return project_id

    created = _supabase_request(
        supabase_url,
        service_key,
        'POST',
        '/rest/v1/projects',
        payload,
        prefer='resolution=merge-duplicates,return=representation',
    )
    row = _first_row(created)
    return (row or {}).get('id')


def sync_supabase_mobile_account(
    *,
    role,
    email,
    password=None,
    full_name='',
    phone='',
    cnic='',
    division='',
    district='',
    tehsil='',
    address='',
    project_code='',
    latitude=None,
    longitude=None,
    project_type='',
    assigned_engineer_email='',
    is_active=True,
    previous_email='',
    owner_phone='',
    status='',
    progress_percent=None,
    current_phase='',
    construction_area_sqft=None,
    plot_size_marla=None,
    start_date=None,
    assigned_date=None,
    estimated_completion=None,
    title='',
    clear_assigned_engineer=False,
):
    """
    Sync dashboard-created engineer/owner credentials and/or house rows into the
    Flutter app Supabase project. Safe to call on create and update.

    Requires MOBILE_SUPABASE_URL + MOBILE_SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_* aliases).
    Password is required only when creating a brand-new Auth user; updates can omit it.
    """
    supabase_url, service_key = get_mobile_supabase_credentials()
    clean_email = normalize_email(email)
    if not supabase_url or not service_key or not clean_email:
        return None

    mobile_role = 'engineer' if role == UserRole.FIELD_ENGINEER else 'owner'
    city = district or division or ''
    location_text = address or ', '.join(p for p in [district, division] if p)

    try:
        user_id = _ensure_supabase_auth_user(
            supabase_url,
            service_key,
            email=clean_email,
            password=password,
            full_name=full_name,
            mobile_role=mobile_role,
            previous_email=previous_email,
            is_active=is_active,
        )
        if not user_id:
            logger.warning(
                'Supabase mobile sync could not resolve auth user for %s (password %s)',
                clean_email,
                'provided' if password else 'missing',
            )
            return None

        _upsert_profile(
            supabase_url,
            service_key,
            user_id=user_id,
            email=clean_email,
            full_name=full_name,
            phone=phone,
            cnic=cnic,
            city=city,
            location_text=location_text,
            mobile_role=mobile_role,
            is_active=is_active,
        )

        if project_code:
            assigned_eng_id = None
            engineer_resolved = False
            if clear_assigned_engineer:
                assigned_eng_id = None
                engineer_resolved = True
            elif assigned_engineer_email:
                eng_profile = _find_profile_by_email(
                    supabase_url, service_key, assigned_engineer_email
                )
                if eng_profile and eng_profile.get('id'):
                    assigned_eng_id = eng_profile['id']
                    engineer_resolved = True
                else:
                    logger.warning(
                        'Assigned engineer %s not found in mobile Supabase profiles; '
                        'house %s synced without engineer link',
                        normalize_email(assigned_engineer_email),
                        project_code,
                    )

            project_payload = build_mobile_project_payload(
                project_code=project_code,
                owner_user_id=user_id if mobile_role == 'owner' else None,
                assigned_engineer_id=assigned_eng_id if engineer_resolved else None,
                owner_phone=owner_phone or (phone if mobile_role == 'owner' else ''),
                district=district,
                tehsil=tehsil,
                address=address,
                city=city,
                latitude=latitude,
                longitude=longitude,
                project_type=project_type,
                status=status,
                progress_percent=progress_percent,
                current_phase=current_phase,
                construction_area_sqft=construction_area_sqft,
                plot_size_marla=plot_size_marla,
                start_date=start_date,
                assigned_date=assigned_date,
                estimated_completion=estimated_completion,
                title=title,
            )
            # If engineer was not resolved, do not include assigned_engineer_id key at all
            # on first insert unless clearing; build_mobile_project_payload already omits None
            # when assigned_engineer_id is None — for clear we need explicit null.
            if clear_assigned_engineer:
                project_payload['assigned_engineer_id'] = None
            elif not engineer_resolved:
                project_payload.pop('assigned_engineer_id', None)

            _upsert_project(supabase_url, service_key, project_payload)

        return user_id
    except Exception as exc:
        logger.warning('Supabase mobile sync skipped/failed cleanly: %s', exc)
        return None


def sync_supabase_mobile_project(project, *, password=None, clear_assigned_engineer=False):
    """
    Push a Django Project row (and its owner profile link) to mobile Supabase.
    Used by house create/update so assignment and metadata stay in sync.
    """
    if project is None:
        return None

    owner_email = normalize_email(getattr(project, 'owner_email', '') or '')
    if not owner_email:
        logger.warning('Cannot sync house %s to mobile: owner_email missing', getattr(project, 'case_id', ''))
        return None

    assigned_eng_email = ''
    assigned_user = getattr(project, 'assigned_engineer', None)
    assigned_junior = getattr(project, 'assigned_junior_engineer', None)
    if assigned_user and getattr(assigned_user, 'email', None):
        assigned_eng_email = assigned_user.email
    elif assigned_junior and getattr(assigned_junior, 'email', None):
        assigned_eng_email = assigned_junior.email

    no_engineer = not assigned_eng_email and (
        clear_assigned_engineer
        or (assigned_user is None and assigned_junior is None)
    )

    progress = getattr(project, 'overall_progress_pct', None)
    # Scratch houses: seed mobile phase as "Not started" until progress moves.
    try:
        progress_val = float(progress or 0)
    except (TypeError, ValueError):
        progress_val = 0.0
    current_phase = '' if progress_val <= 0 else (getattr(project, 'current_stage', '') or '')

    from django.utils import timezone

    assigned_date = None
    if assigned_eng_email or not no_engineer:
        assigned_date = timezone.now().date()

    return sync_supabase_mobile_account(
        role=UserRole.HOUSE_OWNER,
        email=owner_email,
        password=password,
        full_name=getattr(project, 'owner_name', '') or '',
        phone=getattr(project, 'owner_phone', '') or '',
        cnic=getattr(project, 'owner_cnic', '') or '',
        division=getattr(project, 'division', '') or '',
        district=getattr(project, 'district', '') or '',
        tehsil=getattr(project, 'tehsil', '') or '',
        address=getattr(project, 'address', '') or '',
        project_code=getattr(project, 'case_id', '') or '',
        latitude=getattr(project, 'latitude', None),
        longitude=getattr(project, 'longitude', None),
        project_type=getattr(project, 'project_type', '') or '',
        assigned_engineer_email=assigned_eng_email,
        owner_phone=getattr(project, 'owner_phone', '') or '',
        status=getattr(project, 'status', '') or '',
        progress_percent=progress,
        current_phase=current_phase,
        construction_area_sqft=getattr(project, 'covered_area_sqft', None),
        plot_size_marla=getattr(project, 'plot_size_marla', None),
        start_date=getattr(project, 'start_date', None),
        assigned_date=assigned_date,
        estimated_completion=getattr(project, 'expected_completion_date', None),
        title=f"{getattr(project, 'case_id', '')} — {getattr(project, 'owner_name', '')}".strip(' —'),
        clear_assigned_engineer=no_engineer,
    )


def _resolve_mobile_engineer_email(project, engineer_name=''):
    """Resolve the target field engineer's email from incident/project assignment."""
    from apps.accounts.models import JuniorEngineer

    clean_name = (engineer_name or '').strip()
    if clean_name and clean_name.lower() != 'unassigned':
        assigned_junior = getattr(project, 'assigned_junior_engineer', None)
        if assigned_junior and (getattr(assigned_junior, 'name', '') or '').strip().lower() == clean_name.lower():
            if getattr(assigned_junior, 'email', None):
                return normalize_email(assigned_junior.email)

        assigned_user = getattr(project, 'assigned_engineer', None)
        if assigned_user:
            user_label = (assigned_user.get_full_name() or assigned_user.username or '').strip()
            if user_label.lower() == clean_name.lower() and getattr(assigned_user, 'email', None):
                return normalize_email(assigned_user.email)

        je = JuniorEngineer.objects.filter(name__iexact=clean_name).select_related('user').first()
        if je:
            je_email = getattr(je, 'email', '') or (getattr(je.user, 'email', '') if je.user else '')
            if je_email:
                return normalize_email(je_email)

        for candidate in User.objects.filter(role=UserRole.FIELD_ENGINEER, is_active=True).only(
            'first_name', 'last_name', 'username', 'email'
        ):
            full_label = (candidate.get_full_name() or candidate.username or '').strip()
            if full_label.lower() == clean_name.lower() and candidate.email:
                return normalize_email(candidate.email)

    assigned_user = getattr(project, 'assigned_engineer', None)
    if assigned_user and getattr(assigned_user, 'email', None):
        return normalize_email(assigned_user.email)

    assigned_junior = getattr(project, 'assigned_junior_engineer', None)
    if assigned_junior and getattr(assigned_junior, 'email', None):
        return normalize_email(assigned_junior.email)

    return ''


def push_supabase_mobile_notification(
    *,
    user_id,
    title,
    body='',
    notif_type='info',
    category=None,
    project_uuid=None,
):
    """Insert a notification row into the mobile app Supabase `notifications` table."""
    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key or not user_id:
        return None

    clean_type = (notif_type or 'info').strip().lower()
    if clean_type not in ('info', 'warning', 'success'):
        clean_type = 'info'

    payload = {
        'user_id': str(user_id),
        'title': (title or 'Notification').strip(),
        'body': (body or '').strip() or None,
        'type': clean_type,
        'category': (category or clean_type).strip(),
        'is_read': False,
    }
    if project_uuid:
        payload['project_id'] = str(project_uuid)

    payload = {k: v for k, v in payload.items() if v is not None}

    try:
        created = _supabase_request(
            supabase_url,
            service_key,
            'POST',
            '/rest/v1/notifications',
            payload,
            prefer='return=representation',
        )
        return _first_row(created)
    except Exception as exc:
        logger.warning('Supabase mobile notification push failed cleanly: %s', exc)
        return None


def _resolve_supabase_project_and_parties(
    supabase_url,
    service_key,
    project,
    *,
    engineer_name='',
    junior_engineer=None,
):
    """Resolve mobile Supabase project row, project UUID, engineer UUID, and owner UUID."""
    project_row = _find_project_by_code(supabase_url, service_key, getattr(project, 'case_id', ''))
    project_uuid = (project_row or {}).get('id')

    engineer_user_id = None
    eng_email = ''
    if junior_engineer is not None and getattr(junior_engineer, 'email', None):
        eng_email = normalize_email(junior_engineer.email)
    if not eng_email:
        eng_email = _resolve_mobile_engineer_email(project, engineer_name)
    if eng_email:
        profile = _find_profile_by_email(supabase_url, service_key, eng_email)
        engineer_user_id = (profile or {}).get('id')

    if not engineer_user_id and project_row:
        engineer_user_id = project_row.get('assigned_engineer_id')

    owner_user_id = (project_row or {}).get('owner_user_id')
    if not owner_user_id and getattr(project, 'owner_email', None):
        owner_profile = _find_profile_by_email(supabase_url, service_key, project.owner_email)
        owner_user_id = (owner_profile or {}).get('id')

    return project_row, project_uuid, engineer_user_id, owner_user_id


def sync_supabase_safety_incident_alert(incident, *, event='created'):
    """
    Push a safety incident / warning alert to the assigned field engineer's
    mobile Supabase `notifications` feed. Safe when Supabase is unconfigured.
    """
    if incident is None or getattr(incident, 'project', None) is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    project = incident.project
    try:
        _, project_uuid, engineer_user_id, _ = _resolve_supabase_project_and_parties(
            supabase_url,
            service_key,
            project,
            engineer_name=getattr(incident, 'assigned_engineer_name', '') or '',
        )

        if not engineer_user_id:
            logger.warning(
                'Supabase safety incident alert skipped for %s (%s): target engineer profile not resolved',
                getattr(incident, 'incident_code', ''),
                getattr(project, 'case_id', ''),
            )
            return None

        severity = (getattr(incident, 'severity', '') or 'High').strip()
        code = (getattr(incident, 'incident_code', '') or '').strip()
        issue_type = (getattr(incident, 'issue_type', '') or 'Safety Issue').strip()
        desc = (getattr(incident, 'description', '') or '').strip()
        case_id = getattr(project, 'case_id', '') or 'Project'

        if event == 'assigned':
            title = f'Safety Incident Assigned ({severity}): {case_id}'
            fallback_desc = 'Assigned to you for site rectification.'
        else:
            title = f'Safety Alert ({severity}): {case_id}'
            fallback_desc = 'Requires site rectification.'

        code_prefix = f'[{code}] ' if code else ''
        body = f'{code_prefix}{issue_type} — {desc or fallback_desc}'

        return push_supabase_mobile_notification(
            user_id=engineer_user_id,
            title=title,
            body=body,
            notif_type='warning',
            category='safety_incident',
            project_uuid=project_uuid,
        )
    except Exception as exc:
        logger.warning('Supabase safety incident alert sync skipped/failed cleanly: %s', exc)
        return None


def _parse_visit_datetime(raw_value):
    """Return (aware_datetime_or_None, iso_string_or_None, display_label_or_None)."""
    from datetime import date as dt_date, datetime as dt_datetime, timezone as dt_timezone
    from django.utils import timezone
    from django.utils.dateparse import parse_date, parse_datetime

    if raw_value is None or raw_value == '':
        return None, None, None

    dt_val = None
    if isinstance(raw_value, dt_datetime):
        dt_val = raw_value
    elif isinstance(raw_value, dt_date):
        dt_val = dt_datetime(raw_value.year, raw_value.month, raw_value.day, 10, 0, tzinfo=dt_timezone.utc)
    elif isinstance(raw_value, str):
        clean = raw_value.strip()
        parsed_dt = parse_datetime(clean)
        if parsed_dt is not None:
            dt_val = parsed_dt
        else:
            parsed_d = parse_date(clean)
            if parsed_d is not None:
                dt_val = dt_datetime(parsed_d.year, parsed_d.month, parsed_d.day, 10, 0, tzinfo=dt_timezone.utc)

    if dt_val is None:
        return None, str(raw_value), str(raw_value)

    if timezone.is_naive(dt_val):
        dt_val = timezone.make_aware(dt_val, dt_timezone.utc)

    local_dt = timezone.localtime(dt_val)
    return local_dt, local_dt.isoformat(), local_dt.strftime('%d %b %Y')


def sync_supabase_visit_schedule(visit, *, event='scheduled', reason='', sync_next_date=True):
    """
    Sync scheduled inspection visits, re-visits, and visit approvals to mobile Supabase:
    - Patches `projects.next_inspection_at` / `last_inspection_at`
    - Pushes a notification (including re-visit reason) to assigned engineer & owner
    """
    if visit is None or getattr(visit, 'project', None) is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    from django.utils import timezone

    project = visit.project
    try:
        _, project_uuid, engineer_user_id, owner_user_id = _resolve_supabase_project_and_parties(
            supabase_url,
            service_key,
            project,
            engineer_name=getattr(visit, 'assigned_engineer_name', '') or '',
            junior_engineer=getattr(visit, 'assigned_junior_engineer', None),
        )

        if not project_uuid:
            logger.warning(
                'Supabase visit sync skipped for %s: project not found in mobile Supabase',
                getattr(project, 'case_id', ''),
            )
            return None

        visit_dt, visit_iso, visit_date_label = _parse_visit_datetime(getattr(visit, 'visit_date', None))
        now_iso = timezone.now().isoformat()

        project_patch = {}
        if event == 'approved' or getattr(visit, 'status', '') == 'Completed':
            project_patch['last_inspection_at'] = visit_iso or now_iso
        elif sync_next_date and visit_iso:
            project_patch['next_inspection_at'] = visit_iso

        if project_patch:
            project_patch['updated_at'] = now_iso
            _supabase_request(
                supabase_url,
                service_key,
                'PATCH',
                f'/rest/v1/projects?id=eq.{_eq_filter(project_uuid)}',
                project_patch,
            )

        case_id = getattr(project, 'case_id', '') or 'Project'
        visit_type = (getattr(visit, 'visit_type', '') or 'Site Inspection').strip()
        visit_time = (getattr(visit, 'visit_time', '') or '10:00 AM').strip()
        clean_reason = (reason or getattr(visit, 'engineer_remarks', '') or '').strip()
        if clean_reason.startswith('[RE-INSPECTION REQUIRED]:'):
            clean_reason = clean_reason.split(':', 1)[1].strip()

        if event == 'approved':
            notif_type = 'success'
            category = 'visit_approved'
            title = f'Visit Report Approved: {case_id}'
            body = f'{visit_type} verified and approved by admin.'
        elif event == 'revisit' or getattr(visit, 'reinspection_required', False):
            notif_type = 'warning'
            category = 'visit_reinspection'
            title = f'Re-Visit Required: {case_id}'
            when_part = f'Next visit: {visit_date_label} ({visit_time}). ' if (sync_next_date and visit_date_label) else ''
            reason_part = clean_reason or 'Site re-inspection requested by admin.'
            body = f'{when_part}Reason: {reason_part}'
        else:
            notif_type = 'info'
            category = 'visit_scheduled'
            title = f'Inspection Visit Scheduled: {case_id}'
            when_part = f'{visit_date_label} at {visit_time}' if visit_date_label else visit_time
            notes_part = f' Note: {clean_reason}' if clean_reason else ''
            body = f'{visit_type} scheduled for {when_part}.{notes_part}'

        recipients = []
        if engineer_user_id:
            recipients.append(engineer_user_id)
        if owner_user_id and owner_user_id not in recipients:
            recipients.append(owner_user_id)

        pushed = []
        for uid in recipients:
            res = push_supabase_mobile_notification(
                user_id=uid,
                title=title,
                body=body,
                notif_type=notif_type,
                category=category,
                project_uuid=project_uuid,
            )
            if res is not None:
                pushed.append(res)
        return pushed or True
    except Exception as exc:
        logger.warning('Supabase visit sync skipped/failed cleanly: %s', exc)
        return None


def _sanitize_bracket_tag_value(text):
    clean = re.sub(r'\s+', ' ', (text or '').strip())
    return clean.replace('[', '(').replace(']', ')')


def _update_stage_review_description(raw_desc, review_status_value, rectification_text='', remarks=''):
    """Update `[Review Status: ...]` and `[Rectification: ...]` tags while keeping `[AI Payload: ...]` intact."""
    lines = [line.strip() for line in (raw_desc or '').splitlines() if line.strip()]
    kept = []
    ai_payload_lines = []

    for line in lines:
        if line.startswith('[Review Status:') and line.endswith(']'):
            continue
        if line.startswith('[Rectification:') and line.endswith(']'):
            continue
        if line.startswith('[Reviewer Remarks:') and line.endswith(']'):
            continue
        if line.startswith('[AI Payload:') and line.endswith(']'):
            ai_payload_lines.append(line)
            continue
        kept.append(line)

    kept.append(f'[Review Status: {_sanitize_bracket_tag_value(review_status_value)}]')
    if remarks:
        kept.append(f'[Reviewer Remarks: {_sanitize_bracket_tag_value(remarks)}]')
    if rectification_text:
        kept.append(f'[Rectification: {_sanitize_bracket_tag_value(rectification_text)}]')
    kept.extend(ai_payload_lines)
    return '\n'.join(kept)


def sync_supabase_milestone_review(review):
    """
    Push HITL milestone review results (Accepted / Overridden / Rejected) to mobile Supabase:
    1. Updates `[Review Status: ...]` / `[Rectification: ...]` tags on `module04_construction_stages`
       so the app's `Awaiting Review` pill flips to Approved / Rejected.
    2. Inserts a `notifications` row (final grade, remarks, and fix instructions if rejected)
       for the assigned field engineer and homeowner.
    """
    if review is None or getattr(review, 'project', None) is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    project = review.project
    try:
        _, project_uuid, engineer_user_id, owner_user_id = _resolve_supabase_project_and_parties(
            supabase_url,
            service_key,
            project,
        )
        if not project_uuid:
            logger.warning(
                'Supabase review sync skipped for %s M%s: project not found in mobile Supabase',
                getattr(project, 'case_id', ''),
                getattr(review, 'milestone_no', ''),
            )
            return None

        milestone_no = int(getattr(review, 'milestone_no', 0) or 0)
        decision = (getattr(review, 'decision', '') or '').strip().upper()
        grade_label = (
            review.get_final_grade_display()
            if hasattr(review, 'get_final_grade_display')
            else str(getattr(review, 'final_grade', '') or '').replace('_', ' ').title()
        )
        remarks = (getattr(review, 'remarks', '') or '').strip()
        rect_text = (getattr(review, 'rectification_text', '') or '').strip()
        case_id = getattr(project, 'case_id', '') or 'Project'

        if decision == 'REJECTED':
            stage_status_tag = f'Rejected (Grade: {grade_label})'
            notif_type = 'warning'
            title = f'Stage {milestone_no} Rejected — Fix Required: {case_id}'
            parts = [f'Final Grade: {grade_label}.']
            if remarks:
                parts.append(f'Remarks: {remarks}.')
            parts.append(f'Fix Instructions: {rect_text or "Rectification required before re-inspection."}')
            body = ' '.join(parts)
        elif decision == 'OVERRIDDEN':
            stage_status_tag = f'Approved (Overridden · Grade: {grade_label})'
            notif_type = 'success'
            title = f'Stage {milestone_no} Approved (Overridden): {case_id}'
            parts = [f'Final Grade: {grade_label}.']
            parts.append(f'Remarks: {remarks}' if remarks else 'AI assessment overridden and stage approved by reviewer.')
            body = ' '.join(parts)
        else:
            stage_status_tag = f'Approved (Grade: {grade_label})'
            notif_type = 'success'
            title = f'Stage {milestone_no} Approved: {case_id}'
            parts = [f'Final Grade: {grade_label}.']
            parts.append(f'Remarks: {remarks}' if remarks else 'Construction stage verified and approved by review engineer.')
            body = ' '.join(parts)

        # 1. Update module04_construction_stages description tags if row exists in Supabase
        if milestone_no > 0:
            stage_rows = _supabase_request(
                supabase_url,
                service_key,
                'GET',
                f'/rest/v1/module04_construction_stages?project_id=eq.{_eq_filter(project_uuid)}'
                f'&stage_no=eq.{milestone_no}&select=id,description&limit=1',
            )
            stage_row = _first_row(stage_rows)
            if stage_row and stage_row.get('id'):
                new_desc = _update_stage_review_description(
                    stage_row.get('description') or '',
                    stage_status_tag,
                    rectification_text=rect_text if decision == 'REJECTED' else '',
                    remarks=remarks,
                )
                _supabase_request(
                    supabase_url,
                    service_key,
                    'PATCH',
                    f'/rest/v1/module04_construction_stages?id=eq.{_eq_filter(stage_row["id"])}',
                    {'description': new_desc},
                )

        # 2. Push notifications to engineer and owner
        recipients = []
        if engineer_user_id:
            recipients.append(engineer_user_id)
        if owner_user_id and owner_user_id not in recipients:
            recipients.append(owner_user_id)

        pushed = []
        for uid in recipients:
            res = push_supabase_mobile_notification(
                user_id=uid,
                title=title,
                body=body,
                notif_type=notif_type,
                category='milestone_review',
                project_uuid=project_uuid,
            )
            if res is not None:
                pushed.append(res)
        return pushed or True
    except Exception as exc:
        logger.warning('Supabase milestone review sync skipped/failed cleanly: %s', exc)
        return None


def sync_supabase_handover_completion(project, handover):
    """
    Push Final Handover approval & Completion Certificate status to mobile Supabase:
    1. Updates `projects` (`status='completed'`, `progress_percent=100`, `current_phase='Handover complete'`)
    2. Upserts `project_documents` (`doc_type='completion_cert'`, `status='approved'`, `module05_handover_v1` JSON)
    3. Best-effort upserts `module05_handover` and `module05_certificates`
    4. Pushes `'success'` notifications to assigned engineer and homeowner
    """
    if project is None or handover is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    from django.utils import timezone

    try:
        _, project_uuid, engineer_user_id, owner_user_id = _resolve_supabase_project_and_parties(
            supabase_url,
            service_key,
            project,
        )
        if not project_uuid:
            logger.warning(
                'Supabase handover sync skipped for %s: project not found in mobile Supabase',
                getattr(project, 'case_id', ''),
            )
            return None

        now = timezone.now()
        now_iso = now.isoformat()
        case_id = getattr(project, 'case_id', '') or 'Project'
        cert_no = f'ACAG-{case_id}'

        # 1. Mark project completed in mobile Supabase
        _supabase_request(
            supabase_url,
            service_key,
            'PATCH',
            f'/rest/v1/projects?id=eq.{_eq_filter(project_uuid)}',
            {
                'status': 'completed',
                'current_phase': 'Handover complete',
                'progress_percent': 100,
                'updated_at': now_iso,
            },
        )

        # 2. Upsert completion_cert in project_documents (what vigilant-app reads)
        existing_docs = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/project_documents?project_id=eq.{_eq_filter(project_uuid)}'
            '&doc_type=eq.completion_cert&select=id,files_json,notes&order=updated_at.desc&limit=1',
        )
        existing_doc = _first_row(existing_docs)
        existing_payload = {}
        if existing_doc and isinstance(existing_doc.get('files_json'), list):
            for entry in existing_doc['files_json']:
                if isinstance(entry, dict) and entry.get('kind') == 'module05_handover_v1':
                    existing_payload = dict(entry)
                    break

        all_utils = bool(
            handover.electricity_connected
            and handover.gas_connected
            and handover.drainage_connected
            and handover.water_supply_connected
        )
        utilities_ok = all_utils or bool(existing_payload.get('utilities_connected'))
        sat_rating = handover.satisfaction_rating or existing_payload.get('satisfaction_score') or 5

        merged_payload = {
            **existing_payload,
            'kind': 'module05_handover_v1',
            'snag_list_cleared': True,
            'utilities_connected': utilities_ok,
            'maintenance_guide': True,
            'satisfaction_score': sat_rating,
            'certificate_issued': True,
            'updated_at': now_iso,
        }
        summary_parts = [
            f'Certificate: {cert_no}',
            'Approved by ACAG Portal',
            f'Utilities: {"Active" if utilities_ok else "Pending"}',
            f'Rating: {sat_rating}/5',
            'Certificate Issued',
        ]
        if existing_payload.get('hse_pct') is not None:
            summary_parts.append(
                f"HSE: {existing_payload.get('hse_pct')}% · ESS: {existing_payload.get('ess_pct', 100)}%"
            )
        doc_notes = ' | '.join(summary_parts)

        doc_patch = {
            'title': 'Completion certificate',
            'status': 'approved',
            'notes': doc_notes,
            'files_json': [merged_payload],
            'updated_at': now_iso,
        }
        if existing_doc and existing_doc.get('id'):
            _supabase_request(
                supabase_url,
                service_key,
                'PATCH',
                f'/rest/v1/project_documents?id=eq.{_eq_filter(existing_doc["id"])}',
                doc_patch,
            )
        else:
            _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/rest/v1/project_documents',
                {
                    'project_id': project_uuid,
                    'doc_type': 'completion_cert',
                    **doc_patch,
                },
            )

        # 3. Best-effort upsert into module05_handover & module05_certificates
        try:
            handover_row = {
                'project_id': project_uuid,
                'is_completed': True,
                'occupants_count': handover.occupant_count,
                'electricity_connected': bool(handover.electricity_connected),
                'gas_connected': bool(handover.gas_connected),
                'drainage_connected': bool(handover.drainage_connected),
                'satisfaction_score': sat_rating,
                'handed_over_at': (
                    handover.handover_date.isoformat()
                    if getattr(handover, 'handover_date', None)
                    else now_iso
                ),
            }
            handover_row = {k: v for k, v in handover_row.items() if v is not None}
            _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/rest/v1/module05_handover?on_conflict=project_id',
                handover_row,
                prefer='resolution=merge-duplicates,return=representation',
            )
        except Exception as exc:
            logger.debug('Supabase module05_handover upsert notice: %s', exc)

        try:
            plot_val = getattr(project, 'plot_size_marla', None)
            plot_label = (
                f'{int(plot_val) if float(plot_val) == int(float(plot_val)) else plot_val} Marla'
                if plot_val
                else None
            )
            cert_date = (
                handover.handover_date.date().isoformat()
                if getattr(handover, 'handover_date', None)
                else now.date().isoformat()
            )
            cert_row = {
                'project_id': project_uuid,
                'certificate_no': cert_no,
                'owner_name': getattr(project, 'owner_name', '') or 'Homeowner',
                'plot_size_text': plot_label,
                'consultancy_firm': 'ACAG — Government of Punjab',
                'completion_date': cert_date,
                'certificate_text': doc_notes,
            }
            cert_row = {k: v for k, v in cert_row.items() if v is not None}
            _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/rest/v1/module05_certificates?on_conflict=certificate_no',
                cert_row,
                prefer='resolution=merge-duplicates,return=representation',
            )
        except Exception as exc:
            logger.debug('Supabase module05_certificates upsert notice: %s', exc)

        # 4. Push notifications to engineer and owner
        recipients = []
        if engineer_user_id:
            recipients.append(engineer_user_id)
        if owner_user_id and owner_user_id not in recipients:
            recipients.append(owner_user_id)

        notif_title = f'Handover Approved & Certificate Issued: {case_id}'
        notif_body = (
            f'Project {case_id} ({getattr(project, "owner_name", "")}) handover has been signed off. '
            f'Completion certificate {cert_no} is approved.'
        )
        pushed = []
        for uid in recipients:
            res = push_supabase_mobile_notification(
                user_id=uid,
                title=notif_title,
                body=notif_body,
                notif_type='success',
                category='handover_completed',
                project_uuid=project_uuid,
            )
            if res is not None:
                pushed.append(res)
        return pushed or True
    except Exception as exc:
        logger.warning('Supabase handover sync skipped/failed cleanly: %s', exc)
        return None


def sync_supabase_safety_incident_resolution(incident):
    """
    Sync an admin-resolved SafetyIncident back to mobile Supabase:
    - If `CMP-...` (ingested from `complaints`): patch `complaints` row to
      `status='resolved'`, `response_text`, `responded_at`, `updated_at`, and notify
      the homeowner (`raised_by` or resolved project owner).
    - If `INC-...`: notify the assigned field engineer in Supabase `notifications`.
    """
    if incident is None or getattr(incident, 'project', None) is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    from django.utils import timezone

    project = incident.project
    code = (getattr(incident, 'incident_code', '') or '').strip()
    notes = (getattr(incident, 'resolution_notes', '') or '').strip() or 'Resolved by administrator.'
    case_id = getattr(project, 'case_id', '') or 'Project'
    issue_type = (getattr(incident, 'issue_type', '') or 'Safety Issue').strip()

    try:
        _, project_uuid, engineer_user_id, owner_user_id = _resolve_supabase_project_and_parties(
            supabase_url,
            service_key,
            project,
            engineer_name=getattr(incident, 'assigned_engineer_name', '') or '',
        )
        if not project_uuid:
            return None

        resolved_dt = getattr(incident, 'resolved_at', None) or timezone.now()
        resolved_iso = resolved_dt.isoformat()

        if code.upper().startswith('CMP-'):
            prefix = code[4:].lower()
            rows = _supabase_request(
                supabase_url,
                service_key,
                'GET',
                f'/rest/v1/complaints?project_id=eq.{_eq_filter(project_uuid)}'
                '&select=id,raised_by,category,status',
            )
            matched = None
            for row in rows if isinstance(rows, list) else []:
                compact = str(row.get('id') or '').replace('-', '').lower()
                if prefix and compact.startswith(prefix):
                    matched = row
                    break

            target_owner_id = (matched or {}).get('raised_by') or owner_user_id
            if matched and matched.get('id'):
                _supabase_request(
                    supabase_url,
                    service_key,
                    'PATCH',
                    f'/rest/v1/complaints?id=eq.{_eq_filter(matched["id"])}',
                    {
                        'status': 'resolved',
                        'response_text': notes,
                        'responded_at': resolved_iso,
                        'updated_at': resolved_iso,
                    },
                )

            if target_owner_id:
                return push_supabase_mobile_notification(
                    user_id=target_owner_id,
                    title=f'Complaint Resolved: {case_id}',
                    body=f'[{code}] {issue_type} — {notes}',
                    notif_type='success',
                    category='complaint_resolved',
                    project_uuid=project_uuid,
                )
            return True if matched else None

        if engineer_user_id:
            return push_supabase_mobile_notification(
                user_id=engineer_user_id,
                title=f'Safety Incident Resolved: {case_id}',
                body=f'[{code}] {issue_type} — {notes}',
                notif_type='success',
                category='safety_incident',
                project_uuid=project_uuid,
            )
        return None
    except Exception as exc:
        logger.warning('Supabase safety incident resolution sync skipped/failed cleanly: %s', exc)
        return None


def sync_supabase_mobile_user_status(*, email, is_active=True, delete_account=False):
    """
    Synchronize user deactivation, reactivation, or permanent deletion with mobile Supabase
    Auth + `profiles.is_active`. Safe and idempotent when Supabase is unconfigured.
    """
    clean_email = normalize_email(email)
    if not clean_email:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    try:
        profile = _find_profile_by_email(supabase_url, service_key, clean_email)
        auth_uid = _find_auth_user_id_by_email(supabase_url, service_key, clean_email) or (
            (profile or {}).get('id')
        )

        if delete_account and auth_uid:
            try:
                _supabase_request(
                    supabase_url,
                    service_key,
                    'DELETE',
                    f'/auth/v1/admin/users/{auth_uid}',
                )
            except Exception as exc:
                logger.warning('Supabase Auth delete fallback to ban for %s: %s', clean_email, exc)
                _supabase_request(
                    supabase_url,
                    service_key,
                    'PUT',
                    f'/auth/v1/admin/users/{auth_uid}',
                    {'ban_duration': '876000h'},
                )
        elif auth_uid:
            _supabase_request(
                supabase_url,
                service_key,
                'PUT',
                f'/auth/v1/admin/users/{auth_uid}',
                {'ban_duration': 'none' if is_active else '876000h'},
            )

        if profile and profile.get('id'):
            _supabase_request(
                supabase_url,
                service_key,
                'PATCH',
                f'/rest/v1/profiles?id=eq.{_eq_filter(profile["id"])}',
                {'is_active': False if delete_account else bool(is_active)},
            )

        return True if (auth_uid or profile) else None
    except Exception as exc:
        logger.warning('Supabase user status sync skipped/failed cleanly (%s): %s', clean_email, exc)
        return None


def sync_supabase_mobile_project_delete(case_id):
    """Delete a project row in mobile Supabase `projects` when removed from Django."""
    clean_code = (case_id or '').strip()
    if not clean_code:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    try:
        sb_proj = _find_project_by_code(supabase_url, service_key, clean_code)
        if not sb_proj or not sb_proj.get('id'):
            return None
        _supabase_request(
            supabase_url,
            service_key,
            'DELETE',
            f'/rest/v1/projects?id=eq.{_eq_filter(sb_proj["id"])}',
        )
        return True
    except Exception as exc:
        logger.warning('Supabase project delete sync skipped/failed cleanly (%s): %s', clean_code, exc)
        return None


def sync_supabase_ai_hazard_resolution(ai_result, *, resolved_by=None):
    """Notify the assigned mobile field engineer when Admin resolves an AI hazard."""
    photo = getattr(ai_result, 'photo', None)
    project = getattr(photo, 'project', None) if photo else None
    if project is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    try:
        _, project_uuid, engineer_user_id, _ = _resolve_supabase_project_and_parties(
            supabase_url, service_key, project
        )
        if not engineer_user_id:
            return None

        case_id = getattr(project, 'case_id', '') or 'Project'
        stage_no = getattr(photo, 'milestone_no', None)
        defects = getattr(ai_result, 'defects_json', None) or {}
        hazards = defects.get('hazards') if isinstance(defects.get('hazards'), list) else []
        hazard_label = ', '.join(str(h) for h in hazards[:2]) or 'AI Hazard'
        resolver = ''
        if resolved_by is not None:
            resolver = (resolved_by.get_full_name() or resolved_by.username or '').strip()

        stage_label = f'Stage {stage_no}' if stage_no else 'Site inspection'
        by_suffix = f' by {resolver}' if resolver else ''
        return push_supabase_mobile_notification(
            user_id=engineer_user_id,
            title=f'AI Hazard Resolved: {case_id}',
            body=f'[AI-{ai_result.id}] {hazard_label} ({stage_label}) marked resolved{by_suffix}.',
            notif_type='success',
            category='safety_incident',
            project_uuid=project_uuid,
        )
    except Exception as exc:
        logger.warning('Supabase AI hazard resolution sync skipped/failed cleanly: %s', exc)
        return None


def sync_supabase_compliance_status(project, updated_keys=None):
    """
    Sync manual Web Admin compliance overrides (`P`, `E`, `Q`) to mobile Supabase
    `project_modules` and push a notification to engineer & owner.
    """
    if project is None:
        return None

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    from django.utils import timezone

    try:
        _, project_uuid, engineer_user_id, owner_user_id = _resolve_supabase_project_and_parties(
            supabase_url, service_key, project
        )
        if not project_uuid:
            return None

        keys = set(updated_keys or [])
        now_iso = timezone.now().isoformat()
        target_modules = set()
        if 'plans_status' in keys and project.plans_status == 'COMPLETED':
            target_modules.update([1, 2])
        if ('environment_status' in keys and project.environment_status == 'COMPLETED') or (
            'quality_status' in keys and project.quality_status == 'COMPLETED'
        ):
            target_modules.add(5)

        for mod_no in sorted(target_modules):
            try:
                _supabase_request(
                    supabase_url,
                    service_key,
                    'PATCH',
                    f'/rest/v1/project_modules?project_id=eq.{_eq_filter(project_uuid)}&module_no=eq.{mod_no}',
                    {'is_completed': True, 'completed_at': now_iso},
                )
            except Exception as exc:
                logger.debug('Supabase project_modules compliance patch notice: %s', exc)

        labels = []
        if 'plans_status' in keys:
            labels.append(f'Plans (P): {project.plans_status}')
        if 'environment_status' in keys:
            labels.append(f'Environment (E): {project.environment_status}')
        if 'quality_status' in keys:
            labels.append(f'Quality (Q): {project.quality_status}')
        if not labels:
            return None

        case_id = getattr(project, 'case_id', '') or 'Project'
        body = ', '.join(labels)
        pushed = []
        recipients = []
        if engineer_user_id:
            recipients.append(engineer_user_id)
        if owner_user_id and owner_user_id not in recipients:
            recipients.append(owner_user_id)

        for uid in recipients:
            res = push_supabase_mobile_notification(
                user_id=uid,
                title=f'Compliance Updated: {case_id}',
                body=f'Admin updated project compliance — {body}.',
                notif_type='info',
                category='compliance_updated',
                project_uuid=project_uuid,
            )
            if res is not None:
                pushed.append(res)
        return pushed or True
    except Exception as exc:
        logger.warning('Supabase compliance status sync skipped/failed cleanly: %s', exc)
        return None
