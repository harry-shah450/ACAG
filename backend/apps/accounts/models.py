from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Avg

from apps.common.enums import UserRole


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
    must_change_password = models.BooleanField(default=False)
    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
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

    user = models.OneToOneField(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='junior_engineer_record',
    )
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
