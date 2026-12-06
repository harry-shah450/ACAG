from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.enums import (
    MilestoneStatus,
    NotificationType,
    ProjectType,
    QualityGrade,
    ReviewDecision,
    UserRole,
)
from apps.common.models import AuditLog, Notification, SystemSettings
from apps.projects.models import Project, ProjectMilestone
from apps.review.services import ReviewService

User = get_user_model()


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class SystemSettingsAndEnforcementTestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='sec_admin',
            email='sec.admin@gmail.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN,
        )
        self.engineer = User.objects.create_user(
            username='sec_eng',
            email='sec.eng@gmail.com',
            password='EngPassword123!',
            role=UserRole.FIELD_ENGINEER,
        )
        self.project = Project.objects.create(
            case_id='ACAG-SEC-01',
            owner_name='Tariq Mehmood',
            owner_phone='+923001112233',
            owner_cnic_hash='hash_sec_01',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=750.0,
            loan_approved=1500000.0,
            loan_disbursed=500000.0,
            assigned_engineer=self.engineer,
        )
        ProjectMilestone.objects.create(
            project=self.project,
            milestone_no=1,
            status=MilestoneStatus.COMPLETED,
        )
        ProjectMilestone.objects.create(
            project=self.project,
            milestone_no=2,
            status=MilestoneStatus.COMPLETED,
        )
        self.client = APIClient()

    def test_system_settings_crud_and_permissions(self):
        # Non-admin cannot patch settings
        self.client.force_authenticate(user=self.engineer)
        res_forbidden = self.client.patch(
            '/auth/system-settings/',
            {'session_timeout_minutes': 15},
            format='json',
        )
        self.assertEqual(res_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Admin can read defaults and update
        self.client.force_authenticate(user=self.admin)
        res_get = self.client.get('/auth/system-settings/')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data['data']['session_timeout_minutes'], 60)
        self.assertEqual(res_get.data['data']['max_failed_login_attempts'], 5)
        self.assertTrue(res_get.data['data']['email_on_critical_safety_hazard'])
        self.assertTrue(res_get.data['data']['milestone_and_handover_updates'])

        # Validation error for out-of-range values
        res_bad = self.client.patch(
            '/auth/system-settings/',
            {'session_timeout_minutes': 0, 'max_failed_login_attempts': 50},
            format='json',
        )
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid save persists and writes audit log
        res_patch = self.client.patch(
            '/auth/system-settings/',
            {
                'session_timeout_minutes': 20,
                'max_failed_login_attempts': 3,
                'email_on_critical_safety_hazard': False,
                'milestone_and_handover_updates': False,
            },
            format='json',
        )
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        cfg = SystemSettings.get_solo()
        self.assertEqual(cfg.session_timeout_minutes, 20)
        self.assertEqual(cfg.max_failed_login_attempts, 3)
        self.assertFalse(cfg.email_on_critical_safety_hazard)
        self.assertFalse(cfg.milestone_and_handover_updates)
        self.assertTrue(AuditLog.objects.filter(entity_type='system_settings').exists())

    def test_max_failed_login_attempts_locks_and_unlocks_account(self):
        cfg = SystemSettings.get_solo()
        cfg.max_failed_login_attempts = 2
        cfg.save()

        portal_admin2 = User.objects.create_user(
            username='sec_admin_2',
            email='sec.admin2@gmail.com',
            password='Admin2Password123!',
            role=UserRole.ADMIN,
        )

        anon = APIClient()
        res_1 = anon.post(
            '/auth/login/',
            {'email': portal_admin2.email, 'password': 'WrongPassword1!'},
            format='json',
        )
        self.assertEqual(res_1.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('1 attempt(s) remaining', res_1.data['message'])

        res_2 = anon.post(
            '/auth/login/',
            {'email': portal_admin2.email, 'password': 'WrongPassword1!'},
            format='json',
        )
        self.assertEqual(res_2.status_code, 423)

        # Even correct password is blocked while locked
        res_locked = anon.post(
            '/auth/login/',
            {'email': portal_admin2.email, 'password': 'Admin2Password123!'},
            format='json',
        )
        self.assertEqual(res_locked.status_code, 423)

        # Admin activation unlocks account cleanly
        self.client.force_authenticate(user=self.admin)
        unlock_res = self.client.post(f'/users/{portal_admin2.id}/activate/')
        self.assertEqual(unlock_res.status_code, status.HTTP_200_OK)

        res_ok = anon.post(
            '/auth/login/',
            {'email': portal_admin2.email, 'password': 'Admin2Password123!'},
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)

    def test_critical_hazard_email_and_milestone_notification_toggles(self):
        self.client.force_authenticate(user=self.admin)
        mail.outbox.clear()

        # 1. With email_on_critical_safety_hazard=True, logging Critical incident emails admin
        res_crit = self.client.post(
            '/compliance/incidents/',
            {
                'project_id': self.project.id,
                'issue_type': 'Unprotected Scaffolding',
                'severity': 'Critical',
                'description': 'Worker harness missing on roof slab.',
            },
            format='json',
        )
        self.assertEqual(res_crit.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(self.admin.email, mail.outbox[0].to)

        # 2. Turning email_on_critical_safety_hazard=False suppresses email
        self.client.patch(
            '/auth/system-settings/',
            {'email_on_critical_safety_hazard': False, 'milestone_and_handover_updates': False},
            format='json',
        )
        mail.outbox.clear()
        res_crit2 = self.client.post(
            '/compliance/incidents/',
            {
                'project_id': self.project.id,
                'issue_type': 'Exposed Live Wire',
                'severity': 'Critical',
                'description': 'Sub-panel open near damp wall.',
            },
            format='json',
        )
        self.assertEqual(res_crit2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(mail.outbox), 0)

        # 3. With milestone_and_handover_updates=False, milestone review push notifications are suppressed
        before_count = Notification.objects.filter(
            related_project=self.project,
            type=NotificationType.AI_VALIDATION_COMPLETE,
        ).count()
        ReviewService.submit_review(
            project_id=self.project.id,
            milestone_no=1,
            reviewer=self.admin,
            data={
                'decision': ReviewDecision.ACCEPTED,
                'final_grade': QualityGrade.GOOD,
                'remarks': 'Checked offline toggle.',
            },
        )
        after_disabled = Notification.objects.filter(
            related_project=self.project,
            type=NotificationType.AI_VALIDATION_COMPLETE,
        ).count()
        self.assertEqual(before_count, after_disabled)

        # 4. Turning milestone_and_handover_updates=True restores review notifications
        self.client.patch(
            '/auth/system-settings/',
            {'milestone_and_handover_updates': True},
            format='json',
        )
        ReviewService.submit_review(
            project_id=self.project.id,
            milestone_no=2,
            reviewer=self.admin,
            data={
                'decision': ReviewDecision.ACCEPTED,
                'final_grade': QualityGrade.GOOD,
                'remarks': 'Re-enabled notifications.',
            },
        )
        after_enabled = Notification.objects.filter(
            related_project=self.project,
            type=NotificationType.AI_VALIDATION_COMPLETE,
        ).count()
        self.assertGreater(after_enabled, after_disabled)

    def test_timestamps_converted_to_pakistan_local_time(self):
        from datetime import datetime, timezone as dt_timezone

        utc_dt = datetime(2026, 12, 5, 16, 40, 15, tzinfo=dt_timezone.utc)
        notif = Notification.objects.create(
            user=self.admin,
            type=NotificationType.AI_VALIDATION_COMPLETE,
            title='TZ Check Notification',
            body='Verify PKT conversion',
            related_project=self.project,
        )
        Notification.objects.filter(pk=notif.pk).update(created_at=utc_dt)

        log = AuditLog.objects.create(
            user=self.admin,
            action='UPDATE',
            entity_type='project',
            entity_id=self.project.id,
        )
        AuditLog.objects.filter(pk=log.pk).update(created_at=utc_dt)

        self.client.force_authenticate(user=self.admin)
        res_notif = self.client.get('/notifications/')
        self.assertEqual(res_notif.status_code, status.HTTP_200_OK)
        matched_notif = [r for r in res_notif.data['data']['results'] if r['id'] == notif.id][0]
        self.assertEqual(matched_notif['time'], '2026-12-05 09:40 PM')
        self.assertTrue(matched_notif['created_at'].endswith('+05:00'))

        res_audit = self.client.get('/audit-logs/')
        self.assertEqual(res_audit.status_code, status.HTTP_200_OK)
        matched_log = [r for r in res_audit.data['data']['results'] if r['id'] == log.id][0]
        self.assertEqual(matched_log['timestamp'], '2026-12-05 09:40:15 PM')
