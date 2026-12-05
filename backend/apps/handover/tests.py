import os
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.enums import ComplianceStatus, HandoverStatus, MilestoneStatus, ProjectType, UserRole
from apps.compliance.models import ESSCheck, ESSInspection, HSECheck
from apps.handover.models import Handover
from apps.handover.services import HandoverService
from apps.projects.models import Project, ProjectMilestone, Visit

User = get_user_model()


class HandoverAPITestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='ho_admin',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.field_engineer = User.objects.create_user(
            username='ho_fe',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.beneficiary = User.objects.create_user(
            username='ho_ben',
            password='password123',
            role=UserRole.HOUSE_OWNER,
        )

        self.project = Project.objects.create(
            case_id='HO-0001',
            owner_name='Handover Owner',
            owner_phone='+923000000000',
            owner_cnic_hash='hash_ho_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1200.0,
            loan_approved=3000000.0,
            loan_disbursed=3000000.0,
            assigned_engineer=self.field_engineer,
            quality_status=ComplianceStatus.COMPLETED,
        )

        self.client = APIClient()

    def test_handover_eligibility_check(self):
        self.client.force_authenticate(user=self.admin)

        # Initially ineligible because 0/15 milestones completed
        res1 = self.client.get(f'/projects/{self.project.id}/handover/eligible/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertFalse(res1.data['data']['eligible'])

        # Complete all 15 milestones
        for i in range(1, 16):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.COMPLETED,
                completed_date=timezone.now(),
            )

        # Create visit, HSECheck, and ESSCheck
        visit = Visit.objects.create(
            project=self.project,
            engineer=self.field_engineer,
            visit_no='ONE',
            visit_date=timezone.now().date(),
            latitude=31.5,
            longitude=74.3,
            progress_pct_reported=100.0,
        )

        HSECheck.objects.create(
            visit=visit,
            item_key='PPE_WORN',
            answer='YES',
        )

        ESSCheck.objects.create(
            visit=visit,
            trees_requiring_permission=False,
            near_settlements=False,
            near_drainage_nullah=False,
            blocks_right_of_way=False,
        )

        # Now eligible!
        res2 = self.client.get(f'/projects/{self.project.id}/handover/eligible/')
        self.assertTrue(res2.data['data']['eligible'])

    def test_handover_sign_and_certificate(self):
        # Prepare eligible project
        for i in range(1, 16):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.COMPLETED,
            )
        visit = Visit.objects.create(
            project=self.project,
            engineer=self.field_engineer,
            visit_no='ONE',
            visit_date=timezone.now().date(),
            latitude=31.5,
            longitude=74.3,
            progress_pct_reported=100.0,
        )
        HSECheck.objects.create(visit=visit, item_key='PPE_WORN', answer='YES')
        ESSCheck.objects.create(visit=visit)

        # Beneficiary signs
        self.client.force_authenticate(user=self.beneficiary)
        res_ben = self.client.post(f'/projects/{self.project.id}/handover/sign/', {'role': 'beneficiary'}, format='json')
        self.assertEqual(res_ben.status_code, status.HTTP_200_OK)

        # Engineer signs
        self.client.force_authenticate(user=self.field_engineer)
        res_eng = self.client.post(f'/projects/{self.project.id}/handover/sign/', {'role': 'engineer'}, format='json')
        self.assertEqual(res_eng.status_code, status.HTTP_200_OK)

        # Should be HANDED_OVER now
        handover = Handover.objects.get(project=self.project)
        self.assertEqual(handover.handover_status, HandoverStatus.HANDED_OVER)
        self.assertTrue(os.path.exists(handover.certificate_path.lstrip('/')))

    def test_handover_summary_and_records(self):
        self.client.force_authenticate(user=self.admin)

        res_sum = self.client.get('/handover/summary/')
        self.assertEqual(res_sum.status_code, status.HTTP_200_OK)

        res_rec = self.client.get('/handover/records/?division=Lahore')
        self.assertEqual(res_rec.status_code, status.HTTP_200_OK)

    def test_handover_eligible_with_ess_inspection(self):
        self.client.force_authenticate(user=self.admin)

        for i in range(1, 16):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.COMPLETED,
                completed_date=timezone.now(),
            )

        ESSInspection.objects.create(
            inspection_code='ESS-0099',
            project=self.project,
            inspection_date=timezone.now().date(),
            answers_json={'ppe_worn': 'YES', 'trees_requiring_permission': 'NO'},
            score=100,
            status='CLEARED',
        )

        res = self.client.get(f'/projects/{self.project.id}/handover/eligible/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['data']['eligible'])
        self.assertEqual(res.data['data']['reasons'], [])

    def test_handover_patch_and_records_include_elevation_and_rating(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'electricity_connected': True,
            'satisfaction_rating': 5,
            'front_elevation_ai': {
                'is_single_storey': True,
                'estimated_area_sqft': 785,
                'roof_completed': True,
            },
        }
        res_patch = self.client.patch(f'/projects/{self.project.id}/handover/', payload, format='json')
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data['data']['satisfaction_rating'], 5)
        self.assertTrue(res_patch.data['data']['front_elevation_ai']['is_single_storey'])

        res_rec = self.client.get('/handover/records/?division=Lahore')
        self.assertEqual(res_rec.status_code, status.HTTP_200_OK)
        record = next((r for r in res_rec.data['data']['results'] if r['project_id'] == self.project.id), None)
        self.assertIsNotNone(record)
        self.assertEqual(record['satisfaction_rating'], 5)
        self.assertEqual(record['front_elevation_ai']['estimated_area_sqft'], 785)


class HandoverSupabaseSyncTestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='ho_sync_admin',
            email='ho_sync_admin@example.com',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.field_engineer = User.objects.create_user(
            username='ho_sync_fe',
            email='ho.fe@example.com',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.beneficiary = User.objects.create_user(
            username='ho_sync_ben',
            email='ho.owner@example.com',
            password='password123',
            role=UserRole.HOUSE_OWNER,
        )
        self.project = Project.objects.create(
            case_id='HO-SYNC-01',
            owner_name='Farida Begum',
            owner_phone='+923001119900',
            owner_email='ho.owner@example.com',
            owner_cnic_hash='hash_ho_sync',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=800.0,
            loan_approved=3000000.0,
            loan_disbursed=3000000.0,
            assigned_engineer=self.field_engineer,
            quality_status=ComplianceStatus.COMPLETED,
        )
        # Complete all mandatory milestones (1..12, 14, 15; skip optional stage 13)
        for i in range(1, 16):
            if i == 13:
                continue
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.COMPLETED,
                completed_date=timezone.now(),
            )
        ESSInspection.objects.create(
            inspection_code='ESS-SYNC-1',
            project=self.project,
            inspection_date=timezone.now().date(),
            answers_json={'1': 'YES', '7': 'YES'},
            score=100,
            status='CLEARED',
        )
        self.client = APIClient()

    def test_handover_sign_syncs_completed_status_cert_and_notifications(self):
        from unittest.mock import patch

        calls = []

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-ho-1',
                    'project_code': 'HO-SYNC-01',
                    'assigned_engineer_id': 'sb-eng-ho',
                    'owner_user_id': 'sb-owner-ho',
                }]
            if method == 'GET' and 'ho.fe%40example.com' in path:
                return [{'id': 'sb-eng-ho', 'email': 'ho.fe@example.com', 'role': 'engineer'}]
            if method == 'GET' and path.startswith('/rest/v1/project_documents?'):
                return [{
                    'id': 'sb-doc-ho-1',
                    'files_json': [{
                        'kind': 'module05_handover_v1',
                        'hse_pct': 100,
                        'ess_pct': 100,
                        'checklist_answers': {'PPE': True},
                    }],
                }]
            if method == 'PATCH' and path.startswith('/rest/v1/projects?'):
                return [{'id': 'sb-proj-ho-1', **(payload or {})}]
            if method == 'PATCH' and path.startswith('/rest/v1/project_documents?'):
                return [{'id': 'sb-doc-ho-1', **(payload or {})}]
            if method == 'POST' and path == '/rest/v1/notifications':
                return [{'id': 'notif-ho', **(payload or {})}]
            return [payload] if payload else []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            self.client.force_authenticate(user=self.admin)
            self.client.patch(f'/projects/{self.project.id}/handover/', {
                'electricity_connected': True,
                'gas_connected': True,
                'drainage_connected': True,
                'water_supply_connected': True,
                'satisfaction_rating': 5,
            }, format='json')

            self.client.force_authenticate(user=self.beneficiary)
            res_ben = self.client.post(f'/projects/{self.project.id}/handover/sign/', {'role': 'beneficiary'}, format='json')
            self.assertEqual(res_ben.status_code, status.HTTP_200_OK)

            self.client.force_authenticate(user=self.field_engineer)
            res_eng = self.client.post(f'/projects/{self.project.id}/handover/sign/', {'role': 'engineer'}, format='json')
            self.assertEqual(res_eng.status_code, status.HTTP_200_OK)

            self.project.refresh_from_db()
            self.assertEqual(self.project.status, 'Completed')

            proj_patches = [c[2] for c in calls if c[0] == 'PATCH' and c[1].startswith('/rest/v1/projects?')]
            self.assertEqual(len(proj_patches), 1)
            self.assertEqual(proj_patches[0]['status'], 'completed')
            self.assertEqual(proj_patches[0]['progress_percent'], 100)

            doc_patches = [c[2] for c in calls if c[0] == 'PATCH' and c[1].startswith('/rest/v1/project_documents?')]
            self.assertEqual(len(doc_patches), 1)
            self.assertEqual(doc_patches[0]['status'], 'approved')
            cert_item = doc_patches[0]['files_json'][0]
            self.assertTrue(cert_item['certificate_issued'])
            self.assertEqual(cert_item['hse_pct'], 100)

            cert_posts = [c[2] for c in calls if c[0] == 'POST' and c[1].startswith('/rest/v1/module05_certificates')]
            self.assertEqual(len(cert_posts), 1)
            self.assertEqual(cert_posts[0]['certificate_no'], 'ACAG-HO-SYNC-01')

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual({n['user_id'] for n in notifs}, {'sb-eng-ho', 'sb-owner-ho'})
            self.assertEqual(notifs[0]['type'], 'success')
            self.assertEqual(notifs[0]['category'], 'handover_completed')
            self.assertIn('ACAG-HO-SYNC-01', notifs[0]['body'])
