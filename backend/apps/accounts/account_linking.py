import hashlib
import json
import logging
import os
import re
import urllib.error
import urllib.request

from django.contrib.auth import get_user_model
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
        must_change_password = role in (UserRole.HOUSE_OWNER, UserRole.FIELD_ENGINEER)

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
