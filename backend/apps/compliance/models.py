from django.conf import settings
from django.db import models

from apps.common.enums import HSECheckAnswer, HSECheckItem


class HSECheck(models.Model):
    visit = models.ForeignKey(
        'projects.Visit',
        on_delete=models.CASCADE,
        related_name='hse_checks',
    )
    item_key = models.CharField(max_length=50, choices=HSECheckItem.choices)
    answer = models.CharField(max_length=5, choices=HSECheckAnswer.choices)
    remarks = models.TextField(blank=True)
    photo_path = models.CharField(max_length=500, blank=True)

    class Meta:
        unique_together = ('visit', 'item_key')
        ordering = ['visit', 'item_key']

    def __str__(self):
        return f'{self.visit} - {self.get_item_key_display()}'


class ESSCheck(models.Model):
    visit = models.OneToOneField(
        'projects.Visit',
        on_delete=models.CASCADE,
        related_name='ess_check',
    )
    trees_requiring_permission = models.BooleanField(default=False)
    near_settlements = models.BooleanField(default=False)
    near_drainage_nullah = models.BooleanField(default=False)
    blocks_right_of_way = models.BooleanField(default=False)
    remarks = models.TextField(blank=True)
    photo_path = models.CharField(max_length=500, blank=True)

    def __str__(self):
        return f'ESS Check for {self.visit}'


class SafetyIncident(models.Model):
    """Persistent site HSE incident / hazard record."""

    incident_code = models.CharField(max_length=30, unique=True)
    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='safety_incidents',
    )
    issue_type = models.CharField(max_length=255)
    severity = models.CharField(max_length=30, default='High')  # Low | Medium | High | Critical
    status = models.CharField(max_length=30, default='Open')    # Open | Resolved
    assigned_engineer_name = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    resolution_notes = models.TextField(blank=True)
    photo_path = models.CharField(max_length=500, blank=True)
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reported_incidents',
    )
    reported_date = models.DateField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.incident_code} - {self.project.case_id} ({self.severity})'


class ESSInspection(models.Model):
    """Persistent 23-point Environmental & Social Safeguards site inspection."""

    inspection_code = models.CharField(max_length=30, unique=True)
    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='ess_inspections',
    )
    contractor_mason = models.CharField(max_length=255, blank=True)
    engineer_name = models.CharField(max_length=255, blank=True)
    stage = models.CharField(max_length=150, blank=True)
    inspection_date = models.DateField()
    answers_json = models.JSONField(default=dict)
    item_remarks_json = models.JSONField(default=dict, blank=True)
    yes_count = models.IntegerField(default=0)
    no_count = models.IntegerField(default=0)
    na_count = models.IntegerField(default=0)
    score = models.IntegerField(default=0)
    status = models.CharField(max_length=40, default='CLEARED')  # CLEARED | DEFECTS_REPORTED
    rejected_items_json = models.JSONField(default=list, blank=True)
    general_remarks = models.TextField(blank=True)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='submitted_ess_inspections',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.inspection_code} - {self.project.case_id} ({self.score}%)'
