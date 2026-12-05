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
from rest_framework import serializers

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


def _supabase_request(url, service_key, method, path, payload=None):
    req = urllib.request.Request(
        url=f'{url.rstrip("/")}{path}',
        method=method,
        data=json.dumps(payload).encode('utf-8') if payload is not None else None,
        headers={
            'apikey': service_key,
            'Authorization': f'Bearer {service_key}',
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=representation',
        },
    )
    with urllib.request.urlopen(req, timeout=8) as resp:
        raw = resp.read().decode('utf-8')
        return json.loads(raw) if raw else None


def sync_supabase_mobile_account(
    *,
    role,
    email,
    password,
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
):
    """Optionally sync newly created mobile credentials and project links to external Supabase mobile project."""
    supabase_url = (os.environ.get('MOBILE_SUPABASE_URL') or os.environ.get('SUPABASE_URL') or '').strip()
    service_key = (
        os.environ.get('MOBILE_SUPABASE_SERVICE_ROLE_KEY')
        or os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
        or ''
    ).strip()
    if not supabase_url or not service_key or not email or not password:
        return None

    clean_email = normalize_email(email)
    mobile_role = 'engineer' if role == UserRole.FIELD_ENGINEER else 'owner'

    try:
        user_id = None
        try:
            created = _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/auth/v1/admin/users',
                {
                    'email': clean_email,
                    'password': password,
                    'email_confirm': True,
                    'user_metadata': {
                        'full_name': full_name,
                        'role': mobile_role,
                    },
                },
            )
            user_id = (created or {}).get('id')
        except urllib.error.HTTPError as exc:
            logger.warning('Supabase mobile user create returned %s: %s', exc.code, exc.reason)

        if user_id:
            _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/rest/v1/profiles',
                {
                    'id': user_id,
                    'email': clean_email,
                    'full_name': full_name,
                    'phone': (phone or '').strip(),
                    'cnic': (cnic or '').strip(),
                    'role': mobile_role,
                    'city': district or division or '',
                    'location_text': address or f'{district}, {division}'.strip(', '),
                    'is_active': True,
                },
            )

        if project_code and user_id:
            assigned_eng_id = None
            if assigned_engineer_email:
                try:
                    eng_rows = _supabase_request(
                        supabase_url,
                        service_key,
                        'GET',
                        f'/rest/v1/profiles?email=eq.{normalize_email(assigned_engineer_email)}&select=id&limit=1',
                    )
                    if isinstance(eng_rows, list) and eng_rows:
                        assigned_eng_id = eng_rows[0].get('id')
                except Exception:
                    assigned_eng_id = None

            _supabase_request(
                supabase_url,
                service_key,
                'POST',
                '/rest/v1/projects',
                {
                    'project_code': project_code,
                    'owner_user_id': user_id,
                    'assigned_engineer_id': assigned_eng_id,
                    'district': district or '',
                    'tehsil': tehsil or '',
                    'address': address or '',
                    'latitude': latitude,
                    'longitude': longitude,
                    'project_type': project_type or 'VACANT_PLOT',
                },
            )
        return user_id
    except Exception as exc:
        logger.warning('Supabase mobile sync skipped/failed cleanly: %s', exc)
        return None
