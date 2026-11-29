from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.accounts.models import EngineerProfile, JuniorEngineer, RolePermission, User, get_allowed_pages_for_user
from apps.common.enums import AuditAction, PORTAL_PAGE_KEYS, PORTAL_ROLES, UserRole
from apps.common.utils import log_audit


class UserSerializer(serializers.ModelSerializer):
    allowed_pages = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'phone', 'role',
            'division', 'district', 'is_active', 'created_at',
            'allowed_pages',
        )
        read_only_fields = ('id', 'created_at', 'allowed_pages')

    def get_allowed_pages(self, obj):
        return get_allowed_pages_for_user(obj)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        from django.contrib.auth import authenticate

        user = authenticate(
            username=attrs['username'],
            password=attrs['password'],
        )
        if user is None:
            raise serializers.ValidationError('Invalid username or password.')
        if not user.is_active:
            raise serializers.ValidationError('This account has been deactivated.')
        attrs['user'] = user
        return attrs


class RegisterUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = (
            'username', 'email', 'phone', 'password',
            'role', 'division', 'district',
        )

    def validate_role(self, value):
        valid_roles = set(PORTAL_ROLES)
        if value not in valid_roles:
            raise serializers.ValidationError(
                f'Invalid role. Must be one of: {", ".join(sorted(valid_roles))}'
            )
        return value

    def validate(self, attrs):
        required_fields = ['username', 'password', 'role']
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
        fields = ('email', 'phone', 'division', 'district', 'is_active', 'role')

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
        return user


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


class JuniorEngineerSerializer(serializers.ModelSerializer):
    class Meta:
        model = JuniorEngineer
        fields = (
            'id', 'sr_no', 'name', 'cnic', 'email', 'phone',
            'degree_16', 'degree_18', 'division', 'assigned_district',
            'is_active', 'created_at',
        )
        read_only_fields = ('id', 'created_at')



class ForgotPasswordRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=False)
    email = serializers.CharField(required=False, allow_blank=False)

    def validate(self, attrs):
        identifier = (attrs.get('identifier') or attrs.get('email') or '').strip()
        if not identifier:
            raise serializers.ValidationError({'identifier': 'Please enter your email or username.'})
        attrs['identifier'] = identifier
        return attrs


class VerifyPasswordOTPSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=False)
    email = serializers.CharField(required=False, allow_blank=False)
    otp = serializers.CharField(min_length=6, max_length=6)

    def validate(self, attrs):
        identifier = (attrs.get('identifier') or attrs.get('email') or '').strip()
        if not identifier:
            raise serializers.ValidationError({'identifier': 'Email or username is required.'})
        otp = attrs.get('otp', '').strip()
        if not otp.isdigit() or len(otp) != 6:
            raise serializers.ValidationError({'otp': 'OTP must be a 6-digit code.'})
        attrs['identifier'] = identifier
        attrs['otp'] = otp
        return attrs


class ResetPasswordSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=False)
    email = serializers.CharField(required=False, allow_blank=False)
    reset_token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        identifier = (attrs.get('identifier') or attrs.get('email') or '').strip()
        if not identifier:
            raise serializers.ValidationError({'identifier': 'Email or username is required.'})
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        try:
            validate_password(attrs['new_password'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})
        attrs['identifier'] = identifier
        return attrs


class RolePermissionSerializer(serializers.Serializer):
    allowed_pages = serializers.ListField(
        child=serializers.ChoiceField(choices=PORTAL_PAGE_KEYS),
        allow_empty=True,
    )

    def validate_allowed_pages(self, value):
        seen = []
        for page in value:
            if page not in seen:
                seen.append(page)
        return seen
