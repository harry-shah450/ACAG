from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Avg

from apps.common.enums import DEFAULT_SUB_ADMIN_PAGES, PORTAL_PAGE_KEYS, UserRole


class User(AbstractUser):
    role = models.CharField(
        max_length=30,
        choices=UserRole.choices,
        default=UserRole.HOUSE_OWNER,
    )
    phone = models.CharField(max_length=20, blank=True)
    cnic_hash = models.CharField(max_length=128, blank=True)
    division = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.username} ({self.get_role_display()})'


class EngineerProfile(models.Model):
    """Login-capable engineer profile (linked to a User account)."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='engineer_profile',
    )
    employee_code = models.CharField(max_length=50, unique=True)
    assigned_division = models.CharField(max_length=100)
    assigned_districts = models.JSONField(default=list, blank=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['employee_code']

    def __str__(self):
        return f'{self.employee_code} - {self.user.username}'

    @property
    def average_beneficiary_rating(self):
        result = self.user.ratings_received.aggregate(avg=Avg('rating'))
        return result['avg']

    @property
    def projects_assigned(self):
        return self.user.assigned_projects.count()


class JuniorEngineer(models.Model):
    """Directory of junior engineers for the dashboard (no login accounts).

    Seeded from Junior Engineer.xlsx via data migration.
    """

    sr_no = models.PositiveIntegerField(unique=True)
    name = models.CharField(max_length=255)
    cnic = models.CharField(max_length=20, unique=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    degree_16 = models.CharField(max_length=255, blank=True)
    degree_18 = models.CharField(max_length=255, blank=True)
    division = models.CharField(max_length=100)
    assigned_district = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sr_no']
        verbose_name = 'Junior Engineer'
        verbose_name_plural = 'Junior Engineers'

    def __str__(self):
        return f'{self.sr_no}. {self.name} ({self.division})'


class PasswordResetOTP(models.Model):
    """Stores one-time passcodes for email-based password reset."""

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='password_reset_otps',
    )
    otp_hash = models.CharField(max_length=128)
    reset_token = models.CharField(max_length=64, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    is_verified = models.BooleanField(default=False)
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'PasswordResetOTP(user={self.user.username}, verified={self.is_verified}, used={self.is_used})'


class RolePermission(models.Model):
    """Stores page-level visibility permissions assigned by Admin to Sub-Admin."""

    role = models.CharField(max_length=30, unique=True)
    allowed_pages = models.JSONField(default=list, blank=True)
    updated_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_role_permissions',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['role']

    def __str__(self):
        return f'RolePermission({self.role}: {len(self.allowed_pages or [])} pages)'


def get_allowed_pages_for_user(user):
    """Return list of allowed frontend/API page keys for the given user."""
    if not user or not user.is_authenticated:
        return []
    if user.role == UserRole.ADMIN or user.is_superuser:
        return list(PORTAL_PAGE_KEYS)
    if user.role == UserRole.SUB_ADMIN:
        config = RolePermission.objects.filter(role=UserRole.SUB_ADMIN).first()
        if config is None:
            return list(DEFAULT_SUB_ADMIN_PAGES)
        valid_set = set(PORTAL_PAGE_KEYS)
        return [p for p in (config.allowed_pages or []) if p in valid_set]
    return []
