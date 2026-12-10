import re
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.accounts.account_linking import (
    create_linked_mobile_user,
    normalize_email,
    send_mobile_credentials_email,
    sync_supabase_mobile_account,
    sync_supabase_mobile_user_status,
    validate_pak_phone_value,
    validate_real_email_value,
    validate_strong_password_value,
)
from apps.accounts.models import EngineerProfile, JuniorEngineer, User
from apps.common.enums import AuditAction, PORTAL_ROLES, UserRole
from apps.common.utils import log_audit


def _validate_pak_phone(value):
    return validate_pak_phone_value(value)


def _validate_email_address(value):
    return validate_real_email_value(value)


def _validate_strong_password(value):
    return validate_strong_password_value(value)


class UserSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id', 'username', 'first_name', 'last_name', 'name',
            'email', 'phone', 'role',
            'division', 'district', 'is_active', 'must_change_password', 'created_at',
        )
        read_only_fields = ('id', 'created_at', 'name', 'must_change_password')

    def get_name(self, obj):
        full = f'{obj.first_name or ""} {obj.last_name or ""}'.strip()
        return full or obj.username


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    username = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        from django.contrib.auth import authenticate

        raw_email = (attrs.get('email') or '').strip()
        raw_username = (attrs.get('username') or '').strip()
        password = attrs['password']

        user = None
        if raw_email:
            email_val = _validate_email_address(raw_email)
            matched = User.objects.filter(email__iexact=email_val).order_by('id').first()
            if matched and matched.check_password(password):
                user = matched
            if user is None:
                raise serializers.ValidationError('Invalid email address or password.')
        elif raw_username:
            if '@' in raw_username:
                email_val = _validate_email_address(raw_username)
                matched = User.objects.filter(email__iexact=email_val).order_by('id').first()
                if matched and matched.check_password(password):
                    user = matched
            else:
                user = authenticate(username=raw_username, password=password)
            if user is None:
                raise serializers.ValidationError('Invalid email address or password.')
        else:
            raise serializers.ValidationError({'email': 'Email address is required.'})

        if not user.is_active:
            raise serializers.ValidationError('This account has been deactivated.')
        attrs['user'] = user
        return attrs


class RegisterUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = (
            'username', 'first_name', 'last_name', 'email', 'phone', 'password',
            'role', 'division', 'district',
        )

    def validate_username(self, value):
        clean = (value or '').strip()
        if not clean:
            raise serializers.ValidationError('Username is required.')
        if User.objects.filter(username__iexact=clean).exists():
            raise serializers.ValidationError('This username is already taken.')
        return clean

    def validate_email(self, value):
        clean = (value or '').strip().lower()
        if not clean:
            raise serializers.ValidationError('Email address is required.')
        serializers.EmailField().run_validation(clean)
        if User.objects.filter(email__iexact=clean).exists():
            raise serializers.ValidationError('This email is already taken.')
        return clean

    def validate_phone(self, value):
        return _validate_pak_phone(value)

    def validate_password(self, value):
        return _validate_strong_password(value)

    def validate_role(self, value):
        valid_roles = set(PORTAL_ROLES)
        if value not in valid_roles:
            raise serializers.ValidationError(
                f'Invalid role. Must be one of: {", ".join(sorted(valid_roles))}'
            )
        return value

    def validate(self, attrs):
        required_fields = ['username', 'email', 'password', 'role']
        for field in required_fields:
            if not attrs.get(field):
                raise serializers.ValidationError({field: 'This field is required.'})
        return attrs

    def create(self, validated_data):
        request = self.context.get('request')
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()

        if user.role == UserRole.FIELD_ENGINEER:
            EngineerProfile.objects.create(
                user=user,
                employee_code=f'EMG-{user.id:04d}',
                assigned_division=user.division or '',
                assigned_districts=[user.district] if user.district else [],
            )

        log_audit(
            user=request.user if request and request.user.is_authenticated else None,
            action=AuditAction.CREATE,
            entity_type='user',
            entity_id=user.id,
            after=UserSerializer(user).data,
            request=request,
        )
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('first_name', 'last_name', 'email', 'phone', 'division', 'district', 'is_active', 'role')

    def validate_email(self, value):
        clean = (value or '').strip().lower()
        if not clean:
            raise serializers.ValidationError('Email address is required.')
        serializers.EmailField().run_validation(clean)
        qs = User.objects.filter(email__iexact=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('This email is already taken.')
        return clean

    def validate_phone(self, value):
        return _validate_pak_phone(value)

    def validate_role(self, value):
        valid_roles = set(PORTAL_ROLES)
        if value not in valid_roles:
            raise serializers.ValidationError(
                f'Invalid role. Must be one of: {", ".join(sorted(valid_roles))}'
            )
        return value

    def update(self, instance, validated_data):
        request = self.context.get('request')
        before = UserSerializer(instance).data
        old_email = normalize_email(instance.email)
        old_active = bool(instance.is_active)
        user = super().update(instance, validated_data)
        log_audit(
            user=request.user if request and request.user.is_authenticated else None,
            action=AuditAction.UPDATE,
            entity_type='user',
            entity_id=user.id,
            before=before,
            after=UserSerializer(user).data,
            request=request,
        )
        if user.role in (UserRole.FIELD_ENGINEER, UserRole.HOUSE_OWNER):
            new_email = normalize_email(user.email)
            if (old_email and new_email and old_email != new_email) or (
                'first_name' in validated_data or 'last_name' in validated_data or 'phone' in validated_data
            ):
                sync_supabase_mobile_account(
                    role=user.role,
                    email=new_email or old_email,
                    previous_email=old_email if (old_email and new_email and old_email != new_email) else '',
                    full_name=user.get_full_name() or user.username,
                    phone=user.phone,
                    division=user.division,
                    district=user.district,
                    is_active=user.is_active,
                )
            if bool(user.is_active) != old_active:
                sync_supabase_mobile_user_status(
                    email=new_email or old_email,
                    is_active=bool(user.is_active),
                )
        return user


class ProfileUpdateSerializer(serializers.Serializer):
    """Self-service profile serializer with email and username uniqueness checks."""

    name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    username = serializers.CharField(required=False, allow_blank=False, max_length=150)
    email = serializers.EmailField(required=False, allow_blank=False)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=20)
    division = serializers.CharField(required=False, allow_blank=True, max_length=100)
    district = serializers.CharField(required=False, allow_blank=True, max_length=100)

    def validate_phone(self, value):
        return _validate_pak_phone(value)

    def validate(self, attrs):
        instance = self.instance
        if 'email' in attrs:
            clean_email = attrs['email'].strip().lower()
            if User.objects.filter(email__iexact=clean_email).exclude(pk=instance.pk).exists():
                raise serializers.ValidationError({'email': 'This email is already taken.'})
            attrs['email'] = clean_email
        if 'username' in attrs:
            clean_username = attrs['username'].strip()
            if User.objects.filter(username__iexact=clean_username).exclude(pk=instance.pk).exists():
                raise serializers.ValidationError({'username': 'This username is already taken.'})
            attrs['username'] = clean_username

        return attrs

    def update(self, instance, validated_data):
        request = self.context.get('request')
        before = UserSerializer(instance).data

        if 'name' in validated_data:
            raw_name = (validated_data.pop('name') or '').strip()
            parts = raw_name.split(None, 1)
            instance.first_name = parts[0] if parts else ''
            instance.last_name = parts[1] if len(parts) > 1 else ''
        if 'first_name' in validated_data:
            instance.first_name = (validated_data['first_name'] or '').strip()
        if 'last_name' in validated_data:
            instance.last_name = (validated_data['last_name'] or '').strip()
        if 'phone' in validated_data:
            instance.phone = (validated_data['phone'] or '').strip()
        if 'email' in validated_data:
            instance.email = validated_data['email']
        if 'username' in validated_data:
            instance.username = validated_data['username']
        if 'division' in validated_data:
            instance.division = (validated_data['division'] or '').strip()
        if 'district' in validated_data:
            instance.district = (validated_data['district'] or '').strip()

        instance.save()
        log_audit(
            user=request.user if request and request.user.is_authenticated else instance,
            action=AuditAction.UPDATE,
            entity_type='user',
            entity_id=instance.id,
            before=before,
            after=UserSerializer(instance).data,
            request=request,
        )
        return instance


class EngineerProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    average_beneficiary_rating = serializers.SerializerMethodField()
    projects_assigned = serializers.SerializerMethodField()

    class Meta:
        model = EngineerProfile
        fields = (
            'user_id', 'employee_code', 'assigned_division',
            'assigned_districts', 'joined_at',
            'average_beneficiary_rating', 'projects_assigned',
        )
        read_only_fields = (
            'user_id', 'employee_code', 'assigned_division',
            'assigned_districts', 'joined_at',
            'average_beneficiary_rating', 'projects_assigned',
        )

    def get_average_beneficiary_rating(self, obj):
        return obj.average_beneficiary_rating

    def get_projects_assigned(self, obj):
        return obj.projects_assigned


_ENGINEERING_DEGREE_KEYWORDS = (
    'civil',
    'structural',
    'construction',
    'environmental',
    'electrical',
    'mechanical',
    'architect',
    'geotech',
    'water resource',
    'hydraulic',
    'transportation',
    'highway',
    'building',
    'quantity surveying',
    'urban',
    'town planning',
    'geomatics',
    'infrastructure',
    'agricultural engineering',
)

_NON_ENGINEERING_TERMS = (
    'mbbs',
    'doctor',
    'bds',
    'medical',
    'pharmacy',
    'pharm',
    'nursing',
    'bba',
    'mba',
    'commerce',
    'accounting',
    'history',
    'english',
    'urdu',
    'fine arts',
)


def _validate_engineering_degree(value, field_label='16-Year Degree'):
    clean = (value or '').strip()
    if not clean:
        return ''
    low = clean.lower()
    if any(re.search(rf'\b{re.escape(bad)}\b', low) for bad in _NON_ENGINEERING_TERMS):
        raise serializers.ValidationError(
            f'{field_label} cannot be a non-engineering field (e.g. Medical/Doctor/Commerce).'
        )
    if not any(kw in low for kw in _ENGINEERING_DEGREE_KEYWORDS):
        raise serializers.ValidationError(
            f'{field_label} must be in Civil, Electrical, Environmental, Structural, Architecture, Mechanical, or a related Engineering/Construction discipline.'
        )
    return clean


class JuniorEngineerSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=False)
    confirm_password = serializers.CharField(write_only=True, required=False, allow_blank=False)
    user_id = serializers.IntegerField(read_only=True)
    has_mobile_account = serializers.SerializerMethodField()
    assigned_houses = serializers.SerializerMethodField()
    assigned_houses_count = serializers.SerializerMethodField()
    completed_visits = serializers.SerializerMethodField()
    pending_visits = serializers.SerializerMethodField()

    class Meta:
        model = JuniorEngineer
        fields = (
            'id', 'user_id', 'has_mobile_account',
            'sr_no', 'name', 'cnic', 'email', 'phone',
            'degree_16', 'degree_18', 'division', 'assigned_district',
            'is_active', 'created_at',
            'assigned_houses', 'assigned_houses_count',
            'completed_visits', 'pending_visits',
            'password', 'confirm_password',
        )
        read_only_fields = ('id', 'user_id', 'has_mobile_account', 'created_at')

    def get_has_mobile_account(self, obj):
        return bool(obj.user_id)

    def validate_phone(self, value):
        return _validate_pak_phone(value)

    def validate_degree_16(self, value):
        clean = _validate_engineering_degree(value, field_label='16-Year Degree')
        if not clean:
            raise serializers.ValidationError('16-Year Degree in Civil or related engineering field is required.')
        return clean

    def validate_degree_18(self, value):
        if not (value or '').strip():
            return ''
        return _validate_engineering_degree(value, field_label='18-Year Degree')

    def validate_email(self, value):
        clean = normalize_email(value)
        if not clean:
            if self.instance is None:
                raise serializers.ValidationError('Email address is required.')
            return ''
        clean = validate_real_email_value(clean)
        qs_eng = JuniorEngineer.objects.filter(email__iexact=clean)
        if self.instance:
            qs_eng = qs_eng.exclude(pk=self.instance.pk)
        if qs_eng.exists():
            raise serializers.ValidationError('An engineer with this email is already registered.')
        qs_user = User.objects.filter(email__iexact=clean)
        if self.instance and self.instance.user_id:
            qs_user = qs_user.exclude(pk=self.instance.user_id)
        if qs_user.exists():
            raise serializers.ValidationError('This email is already taken.')
        return clean

    def validate(self, attrs):
        if self.instance is None:
            clean_email = normalize_email(attrs.get('email'))
            if not clean_email:
                raise serializers.ValidationError({'email': 'Email address is required.'})
            attrs['email'] = clean_email

            password = attrs.get('password') or ''
            confirm_password = attrs.get('confirm_password')
            if not password:
                raise serializers.ValidationError({'password': 'Password is required.'})
            validate_strong_password_value(password)
            if confirm_password is not None and confirm_password != password:
                raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        else:
            if 'email' in attrs and not normalize_email(attrs.get('email')):
                raise serializers.ValidationError({'email': 'Email address is required.'})
            password = attrs.get('password')
            confirm_password = attrs.get('confirm_password')
            if password:
                validate_strong_password_value(password)
                if confirm_password is not None and confirm_password != password:
                    raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
            elif confirm_password:
                raise serializers.ValidationError({'password': 'Enter a new password to confirm it.'})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        validated_data.pop('confirm_password', None)

        with transaction.atomic():
            sr_no = validated_data.get('sr_no')
            employee_code = f'JE-{int(sr_no):04d}' if sr_no else ''
            linked_user = create_linked_mobile_user(
                role=UserRole.FIELD_ENGINEER,
                email=validated_data.get('email', ''),
                password=password,
                full_name=validated_data.get('name', ''),
                phone=validated_data.get('phone', ''),
                cnic=validated_data.get('cnic', ''),
                division=validated_data.get('division', ''),
                district=validated_data.get('assigned_district', '') or validated_data.get('division', ''),
                is_active=validated_data.get('is_active', True),
                employee_code=employee_code,
            )
            engineer = JuniorEngineer.objects.create(user=linked_user, **validated_data)

        sync_supabase_mobile_account(
            role=UserRole.FIELD_ENGINEER,
            email=engineer.email,
            password=password,
            full_name=engineer.name,
            phone=engineer.phone,
            cnic=engineer.cnic,
            division=engineer.division,
            district=engineer.assigned_district or engineer.division,
            is_active=engineer.is_active,
        )
        send_mobile_credentials_email(
            role=UserRole.FIELD_ENGINEER,
            email=engineer.email,
            password=password,
            full_name=engineer.name,
            division=engineer.division,
            district=engineer.assigned_district or engineer.division,
            employee_code=f'JE-{int(engineer.sr_no):04d}' if engineer.sr_no else '',
        )
        return engineer

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        validated_data.pop('confirm_password', None)
        old_name = instance.name
        old_email = normalize_email(instance.email)
        old_active = bool(instance.is_active)

        with transaction.atomic():
            for attr, value in validated_data.items():
                setattr(instance, attr, value)
            instance.save()

            if 'name' in validated_data and instance.name != old_name:
                from apps.projects.models import Project, Visit
                Project.objects.filter(assigned_junior_engineer=instance).update(
                    assigned_engineer_name=instance.name
                )
                Visit.objects.filter(assigned_junior_engineer=instance).update(
                    assigned_engineer_name=instance.name
                )

            linked_user = instance.user
            if linked_user:
                if 'name' in validated_data:
                    parts = (instance.name or '').strip().split(None, 1)
                    linked_user.first_name = parts[0] if parts else linked_user.first_name
                    linked_user.last_name = parts[1] if len(parts) > 1 else ''
                if 'email' in validated_data and instance.email:
                    linked_user.email = normalize_email(instance.email)
                if 'phone' in validated_data:
                    linked_user.phone = instance.phone or ''
                if 'division' in validated_data:
                    linked_user.division = instance.division or ''
                if 'assigned_district' in validated_data:
                    linked_user.district = instance.assigned_district or instance.division or ''
                if 'is_active' in validated_data:
                    linked_user.is_active = bool(instance.is_active)
                if password:
                    linked_user.set_password(password)
                linked_user.save()

        # Upsert mobile Auth + profiles even when password is omitted (supports email rename).
        new_email = normalize_email(instance.email)
        email_changed = bool(old_email and new_email and old_email != new_email)
        sync_supabase_mobile_account(
            role=UserRole.FIELD_ENGINEER,
            email=instance.email,
            password=password,
            full_name=instance.name,
            phone=instance.phone,
            cnic=instance.cnic,
            division=instance.division,
            district=instance.assigned_district or instance.division,
            is_active=instance.is_active,
            previous_email=old_email if email_changed else '',
        )
        if bool(instance.is_active) != old_active:
            sync_supabase_mobile_user_status(
                email=instance.email,
                is_active=bool(instance.is_active),
            )
        return instance

    def get_assigned_houses(self, obj):
        from apps.projects.models import Project
        return list(
            Project.objects.filter(assigned_junior_engineer=obj)
            .values_list('case_id', flat=True)
        )

    def get_assigned_houses_count(self, obj):
        from apps.projects.models import Project
        return Project.objects.filter(assigned_junior_engineer=obj).count()

    def get_completed_visits(self, obj):
        from apps.projects.models import Visit
        return Visit.objects.filter(assigned_junior_engineer=obj, status='Completed').count()

    def get_pending_visits(self, obj):
        from apps.projects.models import Visit
        return Visit.objects.filter(assigned_junior_engineer=obj, status='Scheduled').count()



class ForgotPasswordRequestSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    identifier = serializers.CharField(required=False, allow_blank=False)

    def validate(self, attrs):
        raw_email = (attrs.get('email') or '').strip()
        raw_identifier = (attrs.get('identifier') or '').strip()
        if raw_email:
            attrs['identifier'] = _validate_email_address(raw_email)
            attrs['email_only'] = True
        elif raw_identifier:
            attrs['identifier'] = _validate_email_address(raw_identifier)
            attrs['email_only'] = True
        else:
            raise serializers.ValidationError({'email': 'Please enter your email address.'})
        return attrs


class VerifyPasswordOTPSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    otp = serializers.CharField(min_length=6, max_length=6)

    def validate(self, attrs):
        raw = (attrs.get('email') or attrs.get('identifier') or '').strip()
        if not raw:
            raise serializers.ValidationError({'email': 'Email address is required.'})
        clean_email = _validate_email_address(raw)
        otp = attrs.get('otp', '').strip()
        if not otp.isdigit() or len(otp) != 6:
            raise serializers.ValidationError({'otp': 'OTP must be a 6-digit code.'})
        attrs['identifier'] = clean_email
        attrs['otp'] = otp
        return attrs


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    reset_token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        raw = (attrs.get('email') or attrs.get('identifier') or '').strip()
        if not raw:
            raise serializers.ValidationError({'email': 'Email address is required.'})
        clean_email = _validate_email_address(raw)
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        _validate_strong_password(attrs['new_password'])
        try:
            validate_password(attrs['new_password'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})
        attrs['identifier'] = clean_email
        return attrs


class LoginOTPRequestSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    def validate(self, attrs):
        raw = (attrs.get('email') or attrs.get('identifier') or '').strip()
        if not raw:
            raise serializers.ValidationError({'email': 'Please enter a valid email address.'})
        attrs['email'] = _validate_email_address(raw)
        return attrs


class LoginOTPVerifySerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    otp = serializers.CharField(min_length=6, max_length=6)

    def validate(self, attrs):
        raw = (attrs.get('email') or attrs.get('identifier') or '').strip()
        if not raw:
            raise serializers.ValidationError({'email': 'Email address is required.'})
        attrs['email'] = _validate_email_address(raw)
        otp = (attrs.get('otp') or '').strip()
        if not otp.isdigit() or len(otp) != 6:
            raise serializers.ValidationError({'otp': 'OTP must be a 6-digit code.'})
        attrs['otp'] = otp
        return attrs
