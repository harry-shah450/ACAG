from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.enums import (
    ComplianceStatus,
    MilestoneStatus,
    NotificationPriority,
    NotificationType,
    ProjectType,
    QualityGrade,
    ReviewDecision,
    UserRole,
)
from apps.common.models import Notification
from apps.projects.models import Photo, Project, ProjectMilestone
from apps.review.models import AIResult, Review
from apps.review.services import ReviewService

User = get_user_model()


class ReviewAPITestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='rev_admin',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.reviewer = User.objects.create_user(
            username='rev_engineer',
            password='password123',
            role=UserRole.BACKEND_REVIEW_ENGINEER,
        )
        self.field_engineer = User.objects.create_user(
            username='fe_user',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.house_owner = User.objects.create_user(
            username='ho_user',
            password='password123',
            role=UserRole.HOUSE_OWNER,
        )

        self.project = Project.objects.create(
            case_id='REV-0001',
            owner_name='Review Owner',
            owner_phone='+923000000000',
            owner_cnic_hash='hash_rev_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=10.0,
            covered_area_sqft=2000.0,
            loan_approved=4000000.0,
            loan_disbursed=1000000.0,
            assigned_engineer=self.field_engineer,
            quality_status=ComplianceStatus.PENDING,
        )

        # Milestone 1 completed
        self.pm1 = ProjectMilestone.objects.create(
            project=self.project,
            milestone_no=1,
            status=MilestoneStatus.COMPLETED,
            completed_date=timezone.now(),
            completed_by=self.field_engineer,
        )
        # Milestone 2 pending
        self.pm2 = ProjectMilestone.objects.create(
            project=self.project,
            milestone_no=2,
            status=MilestoneStatus.PENDING,
        )

        self.photo1 = Photo.objects.create(
            project=self.project,
            milestone_no=1,
            image_ref='https://storage.vigilant.com/p1.jpg',
            latitude=31.5,
            longitude=74.3,
            gps_accuracy_m=5.0,
            captured_at=timezone.now(),
            uploaded_by=self.field_engineer,
        )

        self.client = APIClient()

    def test_review_queue_listing_and_filtering(self):
        self.client.force_authenticate(user=self.reviewer)

        res = self.client.get('/review/queue/?division=Lahore')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['data']['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['project_id'], self.project.id)
        self.assertEqual(results[0]['milestone_no'], 1)

    def test_review_detail_view(self):
        self.client.force_authenticate(user=self.reviewer)

        # Create AI result
        AIResult.objects.create(
            photo=self.photo1,
            proposed_grade=QualityGrade.GOOD,
            confidence_score=92.5,
        )

        res = self.client.get(f'/review/{self.project.id}/1/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['milestone']['no'], 1)
        self.assertEqual(len(res.data['data']['photos']), 1)
        photo_payload = res.data['data']['photos'][0]
        self.assertEqual(photo_payload['ai_result']['proposed_grade'], QualityGrade.GOOD)
        self.assertEqual(photo_payload['latitude'], 31.5)
        self.assertEqual(photo_payload['longitude'], 74.3)
        self.assertEqual(photo_payload['gps_accuracy_m'], 5.0)
        self.assertEqual(res.data['data']['milestone']['milestone_no'], 1)
        self.assertIn('remarks', res.data['data']['milestone'])

    def test_submit_review_accepted(self):
        self.client.force_authenticate(user=self.reviewer)

        payload = {
            'decision': ReviewDecision.ACCEPTED,
            'final_grade': QualityGrade.GOOD,
            'remarks': 'Work looks great',
        }
        res = self.client.post(f'/review/{self.project.id}/1/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        self.project.refresh_from_db()
        self.assertEqual(self.project.quality_status, ComplianceStatus.COMPLETED)

        # Check notification
        notif = Notification.objects.filter(user=self.field_engineer, type=NotificationType.AI_VALIDATION_COMPLETE).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.priority, NotificationPriority.MEDIUM)

    def test_submit_review_rejected_requires_rectification(self):
        self.client.force_authenticate(user=self.reviewer)

        # Missing rectification_text -> 400
        payload_fail = {
            'decision': ReviewDecision.REJECTED,
            'final_grade': QualityGrade.NOT_SATISFACTORY,
            'remarks': 'Defects present',
        }
        res = self.client.post(f'/review/{self.project.id}/1/', payload_fail, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # With rectification_text -> success
        payload_success = {
            'decision': ReviewDecision.REJECTED,
            'final_grade': QualityGrade.NOT_SATISFACTORY,
            'remarks': 'Rebar spacing incorrect',
            'rectification_text': 'Re-bind rebar mesh with 6 inch center-to-center spacing.',
        }
        res = self.client.post(f'/review/{self.project.id}/1/', payload_success, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        self.project.refresh_from_db()
        self.assertEqual(self.project.quality_status, ComplianceStatus.PENDING)

        notif = Notification.objects.filter(user=self.field_engineer, type=NotificationType.RECTIFICATION_ISSUED).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.priority, NotificationPriority.HIGH)

    def test_review_eligibility_view(self):
        self.client.force_authenticate(user=self.reviewer)

        # Milestone 1 is completed -> eligible
        res1 = self.client.get(f'/review/{self.project.id}/1/eligible/')
        self.assertTrue(res1.data['data']['eligible'])

        # Milestone 2 is pending -> not eligible
        res2 = self.client.get(f'/review/{self.project.id}/2/eligible/')
        self.assertFalse(res2.data['data']['eligible'])

    def test_ai_analyze_photo_endpoints(self):
        self.client.force_authenticate(user=self.admin)

        # Single photo AI result
        res = self.client.post('/ai/analyze-photo/', {
            'photo_id': self.photo1.id,
            'proposed_grade': QualityGrade.VERY_GOOD,
            'confidence_score': 96.0,
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        ai = AIResult.objects.filter(photo=self.photo1).first()
        self.assertIsNotNone(ai)
        self.assertEqual(ai.proposed_grade, QualityGrade.VERY_GOOD)

    def test_permission_restrictions(self):
        # House owner fails with 403
        self.client.force_authenticate(user=self.house_owner)
        res = self.client.get('/review/queue/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Field engineer fails with 403
        self.client.force_authenticate(user=self.field_engineer)
        res = self.client.get('/review/queue/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class ReviewSupabaseSyncTestCase(TestCase):
    def setUp(self):
        self.reviewer = User.objects.create_user(
            username='rev_sync_eng',
            email='rev_sync@example.com',
            password='password123',
            role=UserRole.BACKEND_REVIEW_ENGINEER,
        )
        self.fe_user = User.objects.create_user(
            username='fe_sync_eng',
            email='fe.sync@example.com',
            first_name='Usman',
            last_name='Tariq',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.project = Project.objects.create(
            case_id='REV-SYNC-01',
            owner_name='Amna Bibi',
            owner_phone='+923001112244',
            owner_email='amna.owner@example.com',
            owner_cnic_hash='hash_rev_sync_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1200.0,
            loan_approved=2000000.0,
            loan_disbursed=500000.0,
            assigned_engineer=self.fe_user,
            assigned_engineer_name='Usman Tariq',
        )
        for m_no in (1, 2, 3):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=m_no,
                status=MilestoneStatus.COMPLETED,
                completed_date=timezone.now(),
                completed_by=self.fe_user,
            )
        self.client = APIClient()
        self.client.force_authenticate(user=self.reviewer)

    def test_accept_override_and_reject_sync_notifications_and_stage_status(self):
        import os
        from unittest.mock import patch

        calls = []
        sample_desc = '\n'.join([
            'Layout pegs checked',
            '[Review Status: Awaiting Review]',
            '[AI Payload: {"schema_version":"acag_ai_v1"}]',
        ])

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-rev-1',
                    'project_code': 'REV-SYNC-01',
                    'assigned_engineer_id': 'sb-eng-usman',
                    'owner_user_id': 'sb-owner-amna',
                }]
            if method == 'GET' and 'fe.sync%40example.com' in path:
                return [{'id': 'sb-eng-usman', 'email': 'fe.sync@example.com', 'role': 'engineer'}]
            if method == 'GET' and path.startswith('/rest/v1/module04_construction_stages?'):
                return [{'id': 'sb-stage-1', 'description': sample_desc}]
            if method == 'PATCH' and path.startswith('/rest/v1/module04_construction_stages?'):
                return [{'id': 'sb-stage-1', **(payload or {})}]
            if method == 'POST' and path == '/rest/v1/notifications':
                return [{'id': 'notif-rev', **(payload or {})}]
            return None

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            # 1. Accept milestone 1
            res_acc = self.client.post(f'/review/{self.project.id}/1/', {
                'decision': ReviewDecision.ACCEPTED,
                'final_grade': QualityGrade.VERY_GOOD,
                'remarks': 'Foundation layout matches drawing.',
            }, format='json')
            self.assertEqual(res_acc.status_code, status.HTTP_201_CREATED)

            patches = [c[2] for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertIn('[Review Status: Approved (Grade: Very Good)]', patches[0]['description'])
            self.assertIn('[Reviewer Remarks: Foundation layout matches drawing.]', patches[0]['description'])
            self.assertIn('[AI Payload: {"schema_version":"acag_ai_v1"}]', patches[0]['description'])
            self.assertNotIn('[Review Status: Awaiting Review]', patches[0]['description'])

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual({n['user_id'] for n in notifs}, {'sb-eng-usman', 'sb-owner-amna'})
            self.assertEqual(notifs[0]['type'], 'success')
            self.assertEqual(notifs[0]['category'], 'milestone_review')
            self.assertIn('Very Good', notifs[0]['body'])
            self.assertIn('Foundation layout matches drawing.', notifs[0]['body'])

            # 2. Override milestone 2
            calls.clear()
            res_ovr = self.client.post(f'/review/{self.project.id}/2/submit/', {
                'decision': ReviewDecision.OVERRIDDEN,
                'final_grade': QualityGrade.SATISFACTORY,
                'remarks': 'Site photos verified manually.',
            }, format='json')
            self.assertEqual(res_ovr.status_code, status.HTTP_201_CREATED)
            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(notifs), 2)
            self.assertEqual(notifs[0]['type'], 'success')
            self.assertIn('Overridden', notifs[0]['title'])
            self.assertIn('Satisfactory', notifs[0]['body'])

            # 3. Reject milestone 3
            calls.clear()
            res_rej = self.client.post(f'/review/{self.project.id}/3/', {
                'decision': ReviewDecision.REJECTED,
                'final_grade': QualityGrade.NOT_SATISFACTORY,
                'remarks': 'Concrete honeycombing observed.',
                'rectification_text': 'Chip loose mortar and re-grout footing corner.',
            }, format='json')
            self.assertEqual(res_rej.status_code, status.HTTP_201_CREATED)

            patches = [c[2] for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertIn('[Review Status: Rejected (Grade: Not Satisfactory)]', patches[0]['description'])
            self.assertIn('[Rectification: Chip loose mortar and re-grout footing corner.]', patches[0]['description'])

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(notifs), 2)
            self.assertEqual(notifs[0]['type'], 'warning')
            self.assertIn('Not Satisfactory', notifs[0]['body'])
            self.assertIn('Concrete honeycombing observed.', notifs[0]['body'])
            self.assertIn('Chip loose mortar and re-grout footing corner.', notifs[0]['body'])

    def test_review_submit_succeeds_even_when_supabase_fails(self):
        import os
        from unittest.mock import patch

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=RuntimeError('Supabase unavailable'),
        ):
            res = self.client.post(f'/review/{self.project.id}/1/', {
                'decision': ReviewDecision.ACCEPTED,
                'final_grade': QualityGrade.GOOD,
                'remarks': 'Approved locally.',
            }, format='json')
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
