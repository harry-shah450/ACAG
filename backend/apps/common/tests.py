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

    def test_failed_login_new_ip_alert_and_audit_monitoring(self):
        cfg = SystemSettings.get_solo()
        cfg.max_failed_login_attempts = 2
        cfg.save()

        # First valid login from IP 10.1.1.10
        res_ok1 = self.client.post(
            '/auth/login/',
            {'email': 'sec.admin@gmail.com', 'password': 'AdminPassword123!', 'portal': 'admin'},
            format='json',
            HTTP_X_FORWARDED_FOR='10.1.1.10',
        )
        self.assertEqual(res_ok1.status_code, status.HTTP_200_OK)

        # Second valid login from new IP 10.2.2.20 triggers new-IP suspicious activity + notification
        res_ok2 = self.client.post(
            '/auth/login/',
            {'email': 'sec.admin@gmail.com', 'password': 'AdminPassword123!', 'portal': 'admin'},
            format='json',
            HTTP_X_FORWARDED_FOR='10.2.2.20',
        )
        self.assertEqual(res_ok2.status_code, status.HTTP_200_OK)
        self.assertTrue(
            AuditLog.objects.filter(entity_type='suspicious_activity', ip_address='10.2.2.20').exists()
        )
        self.assertTrue(
            Notification.objects.filter(title__icontains='New IP Login').exists()
        )

        # Wrong password logs failed_login & triggers lockout notification on attempt 2
        res_f1 = self.client.post(
            '/auth/login/',
            {'email': 'sec.admin@gmail.com', 'password': 'WrongPassword1!', 'portal': 'admin'},
            format='json',
            HTTP_X_FORWARDED_FOR='10.9.9.9',
        )
        self.assertEqual(res_f1.status_code, status.HTTP_401_UNAUTHORIZED)
        res_f2 = self.client.post(
            '/auth/login/',
            {'email': 'sec.admin@gmail.com', 'password': 'WrongPassword1!', 'portal': 'admin'},
            format='json',
            HTTP_X_FORWARDED_FOR='10.9.9.9',
        )
        self.assertEqual(res_f2.status_code, status.HTTP_423_LOCKED)
        self.assertTrue(AuditLog.objects.filter(entity_type='failed_login', ip_address='10.9.9.9').exists())
        self.assertTrue(Notification.objects.filter(title__icontains='Failed Login Alert').exists())

        # AuditLog endpoint returns IP addresses & summary counts
        self.client.force_authenticate(user=self.admin)
        res_logs = self.client.get('/audit-logs/')
        self.assertEqual(res_logs.status_code, status.HTTP_200_OK)
        self.assertIn('summary', res_logs.data['data'])
        self.assertGreaterEqual(res_logs.data['data']['summary']['suspicious_events'], 1)
        self.assertTrue(any(r['ipAddress'] == '10.2.2.20' for r in res_logs.data['data']['results']))

    def test_secure_backup_export_verify_and_restore(self):
        # Non-admin blocked
        self.client.force_authenticate(user=self.engineer)
        self.assertEqual(self.client.get('/auth/backup/export/').status_code, status.HTTP_403_FORBIDDEN)

        # Admin exports checksummed JSON backup
        self.client.force_authenticate(user=self.admin)
        res_exp = self.client.get('/auth/backup/export/')
        self.assertEqual(res_exp.status_code, status.HTTP_200_OK)
        bundle = res_exp.data['data']
        self.assertTrue(bundle['sha256_checksum'])
        self.assertGreater(bundle['total_records'], 0)
        self.assertFalse(any(r.get('model') == 'accounts.user' for r in bundle['records']))

        # Tampered checksum fails cleanly
        tampered = {**bundle, 'sha256_checksum': '0' * 64}
        res_bad = self.client.post('/auth/backup/restore/', {'backup': tampered, 'dry_run': True}, format='json')
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_bad.data['code'], 'CHECKSUM_MISMATCH')

        # Valid dry-run & full recovery succeed cleanly
        res_dry = self.client.post('/auth/backup/restore/', {'backup': bundle, 'dry_run': True}, format='json')
        self.assertEqual(res_dry.status_code, status.HTTP_200_OK)
        self.assertTrue(res_dry.data['data']['verified'])

        res_restore = self.client.post('/auth/backup/restore/', {'backup': bundle, 'dry_run': False}, format='json')
        self.assertEqual(res_restore.status_code, status.HTTP_200_OK)
        self.assertEqual(res_restore.data['data']['restored_records'], bundle['total_records'])

    def test_secure_file_upload_and_formula_sanitization(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.projects.import_utils import read_uploaded_rows

        # Fake .xlsx without ZIP magic bytes is rejected
        bad_xlsx = SimpleUploadedFile('evil.xlsx', b'NOT_A_REAL_ZIP', content_type='application/octet-stream')
        with self.assertRaises(ValueError):
            read_uploaded_rows(uploaded_file=bad_xlsx)

        # CSV formula prefix is sanitized while +92 phone stays intact
        csv_bytes = (
            'House ID & Type,Owner Info,Location,Assigned Engineer,Milestone Progress,Compliance (P/E/Q),Status,Actions\n'
            '"Vacant Plot","=CMD|calc +923001234567","Lahore","Engr. Ali","0%","Pending","Pending","View"\n'
            '"Vacant Plot","+923001234567","Lahore","Engr. Ali","0%","Pending","Pending","View"\n'
        ).encode('utf-8')
        good_csv = SimpleUploadedFile('houses.csv', csv_bytes, content_type='text/csv')
        rows, _ = read_uploaded_rows(uploaded_file=good_csv)
        self.assertFalse(rows[0]['ownerinfo'].startswith('='))
        self.assertEqual(rows[1]['ownerinfo'], '+923001234567')

        # Photo upload rejects script/path traversal and accepts valid PNG base64
        self.client.force_authenticate(user=self.admin)
        res_xss = self.client.post(
            f'/projects/{self.project.id}/photos/',
            {'milestone_no': 1, 'photos': ['<script>alert(1)</script>']},
            format='json',
        )
        self.assertEqual(res_xss.status_code, status.HTTP_400_BAD_REQUEST)

        res_bad_img = self.client.post(
            f'/projects/{self.project.id}/photos/',
            {'milestone_no': 1, 'photos': ['data:image/png;base64,bm90YW5pbWFnZQ==']},
            format='json',
        )
        self.assertEqual(res_bad_img.status_code, status.HTTP_400_BAD_REQUEST)
