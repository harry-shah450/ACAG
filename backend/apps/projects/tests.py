from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.enums import ComplianceStatus, MilestoneStatus, ProjectType, UserRole
from apps.projects.models import MilestoneDefinition, Photo, Project, ProjectMilestone, Visit
from apps.projects.services import ProjectService

User = get_user_model()


class ProjectsAPITestCase(TestCase):
    def setUp(self):
        # Create milestone definitions
        from seeds.management.commands.seed_milestones import MILESTONES
        for milestone_no, name, duration_days, phase in MILESTONES:
            MilestoneDefinition.objects.get_or_create(
                milestone_no=milestone_no,
                defaults={
                    'name': name,
                    'duration_days': duration_days,
                    'phase': phase,
                },
            )

        # Users
        self.admin = User.objects.create_user(
            username='test_admin',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.field_engineer = User.objects.create_user(
            username='test_fe',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.other_engineer = User.objects.create_user(
            username='other_fe',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.house_owner = User.objects.create_user(
            username='test_owner',
            password='password123',
            role=UserRole.HOUSE_OWNER,
            phone='+923001234567',
            cnic_hash='hash_cnic_owner',
        )

        # Project
        self.project = Project.objects.create(
            case_id='TEST-0001',
            owner_name='Test Owner',
            owner_phone='+923001234567',
            owner_cnic_hash='hash_cnic_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5204,
            longitude=74.3587,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=10.0,
            covered_area_sqft=2500.0,
            loan_approved=5000000.00,
            loan_disbursed=2000000.00,
            assigned_engineer=self.field_engineer,
        )
        for i in range(1, 16):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.PENDING,
            )

        self.client = APIClient()

    def test_milestone_order_and_progress_calculation(self):
        # Cannot complete milestone 2 before milestone 1
        with self.assertRaises(Exception):
            ProjectService.complete_milestone(self.project, 2, self.field_engineer)

        # Complete milestone 1
        m1 = ProjectService.complete_milestone(self.project, 1, self.field_engineer, remarks='Done layout')
        self.assertEqual(m1.status, MilestoneStatus.COMPLETED)
        self.assertEqual(self.project.overall_progress_pct, 2.0)
        self.assertEqual(self.project.current_milestone_no, 1)

        # Complete milestone 2
        m2 = ProjectService.complete_milestone(self.project, 2, self.field_engineer, remarks='Excavation done')
        self.assertEqual(m2.status, MilestoneStatus.COMPLETED)
        self.assertEqual(self.project.overall_progress_pct, 5.0)  # 2 + 3
        self.assertEqual(self.project.current_milestone_no, 2)

    def test_visit_sequence_validation(self):
        data = {
            'visit_date': timezone.now().isoformat(),
            'latitude': 31.5204,
            'longitude': 74.3587,
            'progress_pct_reported': 5.0,
            'engineer_remarks': 'First visit',
        }
        # Auto-numbered first visit succeeds as VST-1 when visit_no is blank/None
        v1 = ProjectService.create_visit(self.project, self.field_engineer, visit_no=None, data=data)
        self.assertIsNotNone(v1.id)
        self.assertEqual(v1.visit_no, 'VST-1')

        # Explicit visit numbers (including out-of-order or repeated labels) are accepted cleanly
        v2 = ProjectService.create_visit(self.project, self.field_engineer, visit_no='2', data=data)
        self.assertIsNotNone(v2.id)
        self.assertEqual(v2.visit_no, '2')

        v3 = ProjectService.create_visit(self.project, self.field_engineer, visit_no='1', data=data)
        self.assertIsNotNone(v3.id)
        self.assertEqual(v3.visit_no, '1')

    def test_create_project_engineer_role_validation(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/projects/', {
            'case_id': 'TEST-0002',
            'owner_name': 'New Owner',
            'owner_phone': '+923009999999',
            'owner_cnic_hash': 'hash9999',
            'division': 'Lahore',
            'district': 'Lahore',
            'tehsil': 'Gulberg',
            'latitude': 31.5,
            'longitude': 74.3,
            'project_type': 'VACANT_PLOT',
            'plot_size_marla': 5.0,
            'covered_area_sqft': 1200.0,
            'loan_approved': '1000000.00',
            'loan_disbursed': '500000.00',
            'assigned_engineer': self.house_owner.id,  # Invalid role
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_complete_milestone_endpoint_photo_required(self):
        self.client.force_authenticate(user=self.field_engineer)
        url = f'/projects/{self.project.id}/milestones/1/complete/'

        # Without photos -> fail
        res = self.client.post(url, {'remarks': 'No photo'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res.data['code'], 'PHOTO_REQUIRED')

        # With photos -> success
        res = self.client.post(url, {'remarks': 'With photo', 'photos': ['http://image.url/ref1.jpg']}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'success')
        self.assertEqual(res.data['data']['overall_progress_pct'], 2.0)

    def test_role_based_list_filtering(self):
        # Admin sees project
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/projects/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 1)

        # Assigned Field Engineer sees project
        self.client.force_authenticate(user=self.field_engineer)
        res = self.client.get('/projects/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 1)

        # Other Field Engineer sees 0 projects
        self.client.force_authenticate(user=self.other_engineer)
        res = self.client.get('/projects/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 0)

        # House Owner sees project (matching cnic/phone)
        self.client.force_authenticate(user=self.house_owner)
        res = self.client.get('/projects/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 1)

    def test_phase_filter(self):
        self.client.force_authenticate(user=self.admin)

        # Foundation phase (current_milestone_no is 0)
        res = self.client.get('/projects/?phase=Foundation')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 1)

        # Plinth phase
        res = self.client.get('/projects/?phase=Plinth')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['count'], 0)

    def test_compliance_patch_admin_only(self):
        # Field engineer fails
        self.client.force_authenticate(user=self.field_engineer)
        res = self.client.patch(f'/projects/{self.project.id}/compliance/', {
            'plans_status': ComplianceStatus.COMPLETED
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin succeeds
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(f'/projects/{self.project.id}/compliance/', {
            'plans_status': ComplianceStatus.COMPLETED
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['data']['plans_status'], ComplianceStatus.COMPLETED)

    def test_create_house_creates_linked_owner_and_links_engineer(self):
        from apps.accounts.models import JuniorEngineer
        from django.contrib.auth import get_user_model
        User = get_user_model()

        self.client.force_authenticate(user=self.admin)
        res_eng = self.client.post('/engineers/', {
            'name': 'Salman Tariq',
            'cnic': '35202-7777777-1',
            'email': 'salman.eng@gmail.com',
            'phone': '+923007777777',
            'password': 'Password123!',
            'confirm_password': 'Password123!',
            'degree_16': 'Civil Engineering',
            'division': 'Lahore',
            'assigned_district': 'Lahore',
        }, format='json')
        self.assertEqual(res_eng.status_code, status.HTTP_201_CREATED)
        junior_id = res_eng.data['data']['id']
        junior = JuniorEngineer.objects.get(pk=junior_id)

        # Missing email / password should fail
        res_missing = self.client.post('/projects/', {
            'owner_name': 'Jawad Khan',
            'owner_cnic': '35102-1234567-1',
            'owner_phone': '+923196627244',
            'division': 'Lahore',
            'district': 'Lahore',
        }, format='json')
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid registration creates linked HOUSE_OWNER user and links engineer
        res_ok = self.client.post('/projects/', {
            'owner_name': 'Jawad Khan',
            'owner_cnic': '35102-1234567-1',
            'owner_phone': '+923196627244',
            'owner_email': 'jawad.owner@gmail.com',
            'password': 'Password123!',
            'confirm_password': 'Password123!',
            'division': 'Lahore',
            'district': 'Lahore',
            'address': 'Plot 14, Lahore',
            'project_type': 'VACANT_PLOT',
            'assigned_junior_engineer': junior_id,
        }, format='json')
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        created_project = Project.objects.get(pk=res_ok.data['data']['id'])
        self.assertEqual(created_project.assigned_engineer_id, junior.user_id)

        owner_user = User.objects.get(email='jawad.owner@gmail.com')
        self.assertEqual(owner_user.role, UserRole.HOUSE_OWNER)

        # Owner cannot log into web portal without portal='mobile', and succeeds with portal='mobile'
        owner_client = APIClient()
        blocked_login = owner_client.post('/auth/login/', {
            'email': 'jawad.owner@gmail.com',
            'password': 'Password123!',
        }, format='json')
        self.assertEqual(blocked_login.status_code, status.HTTP_403_FORBIDDEN)

        login_owner = owner_client.post('/auth/login/', {
            'email': 'jawad.owner@gmail.com',
            'password': 'Password123!',
            'portal': 'mobile',
        }, format='json')
        self.assertEqual(login_owner.status_code, status.HTTP_200_OK)
        owner_client.force_authenticate(user=owner_user)
        owner_projects = owner_client.get('/projects/')
        self.assertEqual(owner_projects.status_code, status.HTTP_200_OK)
        self.assertTrue(any(p['id'] == created_project.id for p in owner_projects.data['data']['results']))

        # Linked engineer logs in and sees assigned project
        eng_client = APIClient()
        eng_client.force_authenticate(user=junior.user)
        eng_projects = eng_client.get('/projects/')
        self.assertEqual(eng_projects.status_code, status.HTTP_200_OK)
        self.assertTrue(any(p['id'] == created_project.id for p in eng_projects.data['data']['results']))

        # Project covered_area_sqft model default is 800.0 and photos are included on list/detail
        self.assertEqual(created_project.covered_area_sqft, 800.0)
        Photo.objects.create(
            project=created_project,
            milestone_no=1,
            image_ref='https://storage.vigilant.com/house_front.jpg',
            latitude=31.52,
            longitude=74.35,
            gps_accuracy_m=4.0,
            captured_at=timezone.now(),
            uploaded_by=self.admin,
        )
        list_item = next(p for p in self.client.get('/projects/').data['data']['results'] if p['id'] == created_project.id)
        self.assertEqual(len(list_item['photos']), 1)
        self.assertEqual(list_item['photos'][0]['image_ref'], 'https://storage.vigilant.com/house_front.jpg')
        detail_res = self.client.get(f'/projects/{created_project.id}/')
        self.assertEqual(len(detail_res.data['data']['photos']), 1)

    def test_completed_home_project_type_mapping(self):
        self.client.force_authenticate(user=self.admin)
        for idx, pt in enumerate(('COMPLETED', 'COMPLETED_HOME'), start=1):
            res = self.client.post('/projects/', {
                'owner_name': f'Completed Owner {idx}',
                'owner_cnic': f'35202-888888{idx}-1',
                'owner_phone': f'+92300888888{idx}',
                'owner_email': f'completed.owner{idx}@gmail.com',
                'password': 'Password123!',
                'confirm_password': 'Password123!',
                'division': 'Sargodha',
                'district': 'Sargodha',
                'address': 'Chak 47 NB, Sargodha',
                'project_type': pt,
            }, format='json')
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
            self.assertEqual(res.data['data']['project_type'], ProjectType.COMPLETED_HOME)
            self.assertEqual(res.data['data']['division'], 'Sargodha')

    def test_duplicate_cnic_and_phone_rejected_in_availability_and_create(self):
        self.client.force_authenticate(user=self.admin)
        # First house registration
        first = self.client.post('/projects/', {
            'owner_name': 'First Owner',
            'owner_cnic': '35202-4444441-1',
            'owner_phone': '+923004444441',
            'owner_email': 'first.dup@gmail.com',
            'password': 'Password123!',
            'confirm_password': 'Password123!',
            'division': 'Lahore',
            'district': 'Lahore',
            'address': 'Plot 1, Lahore',
            'project_type': 'VACANT_PLOT',
        }, format='json')
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        # Availability endpoint reports duplicate CNIC and phone
        avail = self.client.get('/users/check-availability/', {
            'cnic': '35202-4444441-1',
            'phone': '+923004444441',
        })
        self.assertEqual(avail.status_code, status.HTTP_200_OK)
        self.assertFalse(avail.data['data']['cnic']['available'])
        self.assertEqual(avail.data['data']['cnic']['message'], 'CNIC already registered.')
        self.assertFalse(avail.data['data']['phone']['available'])
        self.assertEqual(avail.data['data']['phone']['message'], 'Contact phone already registered.')

        # Duplicate CNIC rejected on POST /projects/
        dup_cnic = self.client.post('/projects/', {
            'owner_name': 'Second Owner',
            'owner_cnic': '35202-4444441-1',
            'owner_phone': '+923004444442',
            'owner_email': 'second.dup@gmail.com',
            'password': 'Password123!',
            'confirm_password': 'Password123!',
            'division': 'Lahore',
            'district': 'Lahore',
            'address': 'Plot 2, Lahore',
            'project_type': 'VACANT_PLOT',
        }, format='json')
        self.assertEqual(dup_cnic.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('CNIC already registered.', str(dup_cnic.data))

        # Duplicate Contact Phone rejected on POST /projects/
        dup_phone = self.client.post('/projects/', {
            'owner_name': 'Third Owner',
            'owner_cnic': '35202-4444443-1',
            'owner_phone': '+923004444441',
            'owner_email': 'third.dup@gmail.com',
            'password': 'Password123!',
            'confirm_password': 'Password123!',
            'division': 'Lahore',
            'district': 'Lahore',
            'address': 'Plot 3, Lahore',
            'project_type': 'VACANT_PLOT',
        }, format='json')
        self.assertEqual(dup_phone.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Contact phone already registered.', str(dup_phone.data))


class VisitSupabaseSyncTestCase(TestCase):
    def setUp(self):
        from apps.accounts.models import JuniorEngineer

        self.admin = User.objects.create_user(
            username='visit_admin',
            email='visit_admin@example.com',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.fe_user = User.objects.create_user(
            username='visit_fe',
            email='bilal.visit@example.com',
            first_name='Bilal',
            last_name='Ahmad',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.je = JuniorEngineer.objects.create(
            sr_no=9950,
            user=self.fe_user,
            name='Bilal Ahmad',
            cnic='35202-9950001-1',
            email='bilal.visit@example.com',
            division='Lahore',
        )
        self.project = Project.objects.create(
            case_id='VST-2026-01',
            owner_name='Zainab Bibi',
            owner_phone='+923001119988',
            owner_email='zainab.owner@example.com',
            owner_cnic_hash='hash_vst_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5204,
            longitude=74.3587,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1200.0,
            loan_approved=2000000.0,
            loan_disbursed=500000.0,
            assigned_engineer=self.fe_user,
            assigned_junior_engineer=self.je,
            assigned_engineer_name='Bilal Ahmad',
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_schedule_revisit_and_approve_sync_to_supabase(self):
        import os
        from unittest.mock import patch

        calls = []

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-vst-1',
                    'project_code': 'VST-2026-01',
                    'assigned_engineer_id': 'sb-eng-bilal',
                    'owner_user_id': 'sb-owner-zainab',
                }]
            if method == 'GET' and 'bilal.visit%40example.com' in path:
                return [{'id': 'sb-eng-bilal', 'email': 'bilal.visit@example.com', 'role': 'engineer'}]
            if method == 'PATCH' and path.startswith('/rest/v1/projects?'):
                return [{'id': 'sb-proj-vst-1', **(payload or {})}]
            if method == 'POST' and path == '/rest/v1/notifications':
                return [{'id': 'notif-vst', **(payload or {})}]
            return None

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            # 1. Schedule regular inspection visit
            res_sched = self.client.post('/visits/', {
                'project': self.project.id,
                'case_id': self.project.case_id,
                'assigned_junior_engineer': self.je.id,
                'assigned_engineer_name': 'Bilal Ahmad',
                'visit_date': '2026-12-15',
                'visit_time': '11:00 AM',
                'visit_type': 'Routine Milestone Audit',
                'purpose': 'Check lintel curing',
                'status': 'Scheduled',
            }, format='json')
            self.assertEqual(res_sched.status_code, status.HTTP_201_CREATED)

            patches = [c for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertTrue(patches[0][2]['next_inspection_at'].startswith('2026-12-15'))

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual({n['user_id'] for n in notifs}, {'sb-eng-bilal', 'sb-owner-zainab'})
            self.assertEqual(notifs[0]['type'], 'info')
            self.assertEqual(notifs[0]['category'], 'visit_scheduled')
            self.assertIn('15 Dec 2026', notifs[0]['body'])
            self.assertIn('Check lintel curing', notifs[0]['body'])

            # 2. Schedule re-visit from Houses Management flow
            calls.clear()
            res_revisit = self.client.post('/visits/', {
                'project': self.project.id,
                'case_id': self.project.case_id,
                'assigned_junior_engineer': self.je.id,
                'assigned_engineer_name': 'Bilal Ahmad',
                'visit_date': '2026-12-18',
                'visit_time': '02:00 PM',
                'visit_type': 'Re-Visit Verification',
                'purpose': 'Steel spacing needs re-verification',
                'status': 'Scheduled',
                'reinspection_required': True,
            }, format='json')
            self.assertEqual(res_revisit.status_code, status.HTTP_201_CREATED)
            visit_id = res_revisit.data['data']['id']

            patches = [c for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertTrue(patches[0][2]['next_inspection_at'].startswith('2026-12-18'))

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(notifs), 2)
            self.assertEqual(notifs[0]['type'], 'warning')
            self.assertEqual(notifs[0]['category'], 'visit_reinspection')
            self.assertIn('18 Dec 2026', notifs[0]['body'])
            self.assertIn('Steel spacing needs re-verification', notifs[0]['body'])

            # 3. Order re-inspection on existing Visit with updated date
            calls.clear()
            res_reinspect = self.client.post(f'/visits/{visit_id}/re-inspect/', {
                'reason': 'Photos were blurred; re-check foundation',
                'visit_date': '2026-12-20',
            }, format='json')
            self.assertEqual(res_reinspect.status_code, status.HTTP_200_OK)

            patches = [c for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertTrue(patches[0][2]['next_inspection_at'].startswith('2026-12-20'))

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(notifs), 2)
            self.assertEqual(notifs[0]['type'], 'warning')
            self.assertIn('Photos were blurred; re-check foundation', notifs[0]['body'])

            # 4. Approve visit report
            calls.clear()
            res_approve = self.client.post(f'/visits/{visit_id}/approve/', {}, format='json')
            self.assertEqual(res_approve.status_code, status.HTTP_200_OK)

            patches = [c for c in calls if c[0] == 'PATCH']
            self.assertEqual(len(patches), 1)
            self.assertIn('last_inspection_at', patches[0][2])

            notifs = [c[2] for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(notifs), 2)
            self.assertEqual(notifs[0]['type'], 'success')
            self.assertEqual(notifs[0]['category'], 'visit_approved')

    def test_visit_create_succeeds_even_when_supabase_fails(self):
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
            res = self.client.post('/visits/', {
                'project': self.project.id,
                'visit_date': '2026-12-22',
                'purpose': 'Routine check',
                'status': 'Scheduled',
            }, format='json')
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)


class MobileIngestTestCase(TestCase):
    def setUp(self):
        from apps.accounts.models import JuniorEngineer

        self.admin = User.objects.create_user(
            username='ingest_admin',
            email='ingest_admin@example.com',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.fe_user = User.objects.create_user(
            username='ingest_fe',
            email='ingest.eng@example.com',
            first_name='Hamza',
            last_name='Ali',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.je = JuniorEngineer.objects.create(
            sr_no=9970,
            user=self.fe_user,
            name='Hamza Ali',
            cnic='35202-9970001-1',
            email='ingest.eng@example.com',
            division='Lahore',
        )
        self.project = Project.objects.create(
            case_id='ING-2026-01',
            owner_name='Rashid Khan',
            owner_phone='+923001234999',
            owner_email='rashid.owner@example.com',
            owner_cnic_hash='hash_ing_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5204,
            longitude=74.3587,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1200.0,
            loan_approved=2000000.0,
            loan_disbursed=500000.0,
            assigned_engineer=self.fe_user,
            assigned_junior_engineer=self.je,
            assigned_engineer_name='Hamza Ali',
        )
        for i in range(1, 16):
            ProjectMilestone.objects.create(
                project=self.project,
                milestone_no=i,
                status=MilestoneStatus.PENDING,
            )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_ingest_stages_ai_results_visits_and_media_serving(self):
        import base64
        import json
        import os
        from unittest.mock import patch
        from apps.accounts.mobile_ingest import reset_mobile_ingest_throttle
        from apps.review.models import AIResult

        reset_mobile_ingest_throttle()
        tiny_png_b64 = base64.b64encode(
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde'
        ).decode('ascii')

        ai_payload = {
            'schema_version': 'acag_ai_v1',
            'hazards': ['Crack', 'Missing safety helmet / PPE (Advisory)'],
            'labels': ['Crack', 'Worker'],
            'severity': 'Critical',
            'proposed_grade': 'NOT_SATISFACTORY',
            'resolution_status': 'Pending Review',
            'confidence_score': 92.4,
            'stage_match_confidence': 88.5,
            'blur_score': 142.0,
            'is_blurred': False,
            'stage_status': 'VERIFIED',
            'defects_count': 1,
            'crack_count': 1,
            'spalling_count': 0,
            'ppe_status': 'PPE_WARNING',
            'workers_detected': 1,
            'compliant_workers': 0,
            'helmets_count': 0,
            'vests_count': 0,
            'missing_helmet_workers': 1,
            'ppe_detections': [
                {'class_name': 'no-helmet', 'bbox_normalized': [0.4, 0.1, 0.2, 0.25], 'confidence': 0.87}
            ],
            'model_version': 'YOLOv8m-Run6 + YOLOv8n-PPE + DINOv2',
            'photos': [
                {
                    'photo_index': 0,
                    'status': 'success',
                    'defects_count': 1,
                    'detections': [
                        {'class_id': 0, 'class_name': 'Crack', 'bbox_normalized': [0.2, 0.3, 0.3, 0.2], 'confidence': 0.92}
                    ],
                },
                {
                    'photo_index': 1,
                    'status': 'success',
                    'defects_count': 0,
                    'detections': [],
                },
            ],
        }
        stage_desc = '\n'.join([
            'Layout pegs verified on site',
            '[Visit: #1]',
            '[GPS: 31.52150, 74.35980 ±4m · 15m from plot (Within 50m)]',
            '[Checklist: 3/3 Passed]',
            f'[AI Payload: {json.dumps(ai_payload)}]',
        ])
        stage_uuid = '11111111-1111-1111-1111-111111111111'

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            if path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-ing-1',
                    'project_code': 'ING-2026-01',
                    'status': 'in_progress',
                    'current_phase': 'Site Layout & Excavation',
                    'progress_percent': 2,
                    'project_type': 'UNDER_CONSTRUCTION',
                    'assigned_engineer_id': 'sb-eng-hamza',
                }]
            if path.startswith('/rest/v1/engineer_visits?'):
                return [{
                    'id': 'sb-visit-1',
                    'project_id': 'sb-proj-ing-1',
                    'engineer_id': 'sb-eng-hamza',
                    'visited_at': '2026-12-05T09:30:00+00:00',
                    'next_visit_at': '2026-12-12T09:30:00+00:00',
                    'trigger_source': 'image_upload',
                    'notes': '[Visit #1] Site photo uploaded',
                    'created_at': '2026-12-05T09:30:00+00:00',
                }]
            if path.startswith('/rest/v1/module04_construction_stages?id=eq.'):
                return [{
                    'id': stage_uuid,
                    'image_base64': tiny_png_b64,
                    'images_json': [tiny_png_b64, tiny_png_b64],
                }]
            if path.startswith('/rest/v1/module04_construction_stages?'):
                return [{
                    'id': stage_uuid,
                    'project_id': 'sb-proj-ing-1',
                    'stage_no': 1,
                    'stage_name': 'Site Layout / Excavation',
                    'description': stage_desc,
                    'completed_at': '2026-12-05T09:31:00+00:00',
                    'completed_by': 'sb-eng-hamza',
                }]
            if path.startswith('/rest/v1/project_images?'):
                return [{
                    'id': '22222222-2222-2222-2222-222222222222',
                    'project_id': 'sb-proj-ing-1',
                    'image_url': None,
                    'caption': 'Site Layout / Excavation — Layout pegs verified on site (1/2)',
                    'uploaded_by': 'sb-eng-hamza',
                    'created_at': '2026-12-05T09:31:10+00:00',
                }]
            if path.startswith('/rest/v1/profiles?id=eq.sb-eng-hamza'):
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'full_name': 'Hamza Ali'}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.mobile_ingest._supabase_request',
            side_effect=fake_supabase,
        ):
            res_sync = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync.status_code, status.HTTP_200_OK)
            sync_data = res_sync.data['data']
            self.assertEqual(sync_data['projects_matched'], 1)
            self.assertEqual(sync_data['visits_created'], 1)
            self.assertEqual(sync_data['milestones_completed'], 1)
            self.assertEqual(sync_data['photos_created'], 2)
            self.assertEqual(sync_data['ai_results_synced'], 2)

            # Idempotency check: second sync creates zero duplicates
            res_sync_again = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync_again.status_code, status.HTTP_200_OK)
            self.assertEqual(res_sync_again.data['data']['visits_created'], 0)
            self.assertEqual(res_sync_again.data['data']['photos_created'], 0)
            self.assertEqual(res_sync_again.data['data']['ai_results_synced'], 0)

            self.project.refresh_from_db()
            self.assertEqual(self.project.overall_progress_pct, 2.0)
            self.assertEqual(self.project.current_milestone_no, 1)
            self.assertEqual(self.project.status, 'Under Construction')

            visit = Visit.objects.get(project=self.project)
            self.assertEqual(visit.visit_no, 'VST-1')
            self.assertEqual(visit.status, 'Completed')
            self.assertAlmostEqual(visit.latitude, 31.52150, places=4)
            self.assertAlmostEqual(visit.longitude, 74.35980, places=4)

            photos = list(Photo.objects.filter(project=self.project, milestone_no=1).order_by('image_ref'))
            self.assertEqual(len(photos), 2)
            self.assertAlmostEqual(photos[0].gps_accuracy_m, 4.0, places=1)
            self.assertEqual(photos[0].visit_id, visit.id)

            ai_0 = AIResult.objects.get(photo=photos[0])
            self.assertEqual(ai_0.proposed_grade, 'NOT_SATISFACTORY')
            self.assertAlmostEqual(ai_0.confidence_score, 92.4, places=1)
            self.assertAlmostEqual(ai_0.stage_match_confidence, 88.5, places=1)
            self.assertEqual(ai_0.defects_json['hazards'], ['Crack', 'Missing safety helmet / PPE (Advisory)'])

            # Review queue, Review detail, and AI hazards see ingested data with absolute media URLs
            q_res = self.client.get('/review/queue/')
            self.assertEqual(q_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(item['case_id'] == 'ING-2026-01' and item['milestone_no'] == 1 for item in q_res.data['data']['results']))

            det_res = self.client.get(f'/review/{self.project.id}/1/')
            self.assertEqual(det_res.status_code, status.HTTP_200_OK)
            self.assertEqual(len(det_res.data['data']['photos']), 2)
            self.assertTrue(det_res.data['data']['photos'][0]['image_ref'].startswith('http://testserver/projects/mobile-media/stage/'))

            haz_res = self.client.get('/compliance/ai-hazards/')
            self.assertEqual(haz_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                h['houseId'] == 'ING-2026-01' and h['photoUrl'].startswith('http://testserver/projects/mobile-media/stage/')
                for h in haz_res.data['data']['results']
            ))

            # Media endpoint decodes base64 PNG cleanly without auth
            anon = APIClient()
            media_res = anon.get(f'/projects/mobile-media/stage/{stage_uuid}/0/')
            self.assertEqual(media_res.status_code, status.HTTP_200_OK)
            self.assertEqual(media_res['Content-Type'], 'image/png')
            self.assertTrue(media_res.content.startswith(b'\x89PNG'))

    def test_ingest_house_type_compliance_and_handover_def(self):
        import os
        from unittest.mock import patch
        from apps.accounts.mobile_ingest import reset_mobile_ingest_throttle
        from apps.compliance.models import ESSCheck, ESSInspection, HSECheck
        from apps.handover.models import Handover

        reset_mobile_ingest_throttle()
        checklist_answers = {
            'PPE (helmets & safety boots) worn by workers on site?': True,
            'Dust masks used during cement mixing & brick cutting?': True,
            'Clean drinking water available on site?': True,
            'No child labour present on site?': True,
            'No worker injuries reported during construction?': True,
            'Construction debris cleared & disposed properly?': True,
            'No protected trees damaged without permission?': True,
            'Safe clearance from dense neighbouring settlements?': False,
            'Plot clear of natural drainage / nullah flood path?': True,
            'Materials/work do not block public right-of-way?': True,
        }

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            if path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-ing-1',
                    'project_code': 'ING-2026-01',
                    'status': 'in_progress',
                    'current_phase': 'Handover ready',
                    'progress_percent': 100,
                    'project_type': 'COMPLETED_HOME',
                    'assigned_engineer_id': 'sb-eng-hamza',
                }]
            if path.startswith('/rest/v1/project_documents?'):
                return [{
                    'id': 'sb-doc-1',
                    'project_id': 'sb-proj-ing-1',
                    'status': 'submitted',
                    'notes': 'All utilities verified on site.',
                    'uploaded_by': 'sb-eng-hamza',
                    'updated_at': '2026-12-05T14:00:00+00:00',
                    'files_json': [{
                        'kind': 'module05_handover_v1',
                        'snag_list_cleared': True,
                        'utilities_connected': True,
                        'maintenance_guide': True,
                        'satisfaction_score': 4,
                        'front_elevation_status': 'COMPLIANT',
                        'front_elevation_summary': 'Single-storey front elevation verified.',
                        'front_elevation_checks': ['Storeys: 1', 'Roof: Complete'],
                        'hse_pct': 100,
                        'ess_pct': 75,
                        'ess_site_risk_flag': True,
                        'adverse_ess_items': ['Safe clearance from dense neighbouring settlements?'],
                        'checklist_answers': checklist_answers,
                        'certificate_issued': True,
                        'updated_at': '2026-12-05T14:00:00+00:00',
                    }],
                }]
            if path.startswith('/rest/v1/owner_feedback?'):
                return [{'id': 'fb-1', 'project_id': 'sb-proj-ing-1', 'rating': 5, 'created_at': '2026-12-05T14:05:00+00:00'}]
            if path.startswith('/rest/v1/project_modules?'):
                return [
                    {'project_id': 'sb-proj-ing-1', 'module_no': 1},
                    {'project_id': 'sb-proj-ing-1', 'module_no': 2},
                ]
            if path.startswith('/rest/v1/profiles?id=eq.sb-eng-hamza'):
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'full_name': 'Hamza Ali'}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.mobile_ingest._supabase_request',
            side_effect=fake_supabase,
        ):
            res_sync = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync.status_code, status.HTTP_200_OK)
            sync_data = res_sync.data['data']
            self.assertEqual(sync_data['projects_updated'], 2)
            self.assertEqual(sync_data['compliance_synced'], 1)
            self.assertEqual(sync_data['handovers_synced'], 1)

            self.project.refresh_from_db()
            # D: House type updated & Plans status updated from Module 01+02
            self.assertEqual(self.project.project_type, ProjectType.COMPLETED_HOME)
            self.assertEqual(self.project.plans_status, 'COMPLETED')
            # E: Compliance & site risk flag updated
            self.assertTrue(self.project.site_risk_flag)
            self.assertEqual(self.project.environment_status, 'PENDING')

            ins = ESSInspection.objects.get(project=self.project)
            self.assertEqual(ins.yes_count, 9)
            self.assertEqual(ins.no_count, 1)
            self.assertEqual(ins.score, 90)
            self.assertEqual(ins.status, 'DEFECTS_REPORTED')
            self.assertEqual(len(ins.rejected_items_json), 1)

            self.assertEqual(HSECheck.objects.filter(visit__project=self.project).count(), 6)
            ess_chk = ESSCheck.objects.filter(visit__project=self.project).first()
            self.assertIsNotNone(ess_chk)
            self.assertTrue(ess_chk.near_settlements)
            self.assertFalse(ess_chk.trees_requiring_permission)

            # F: Handover utilities, front elevation AI, rating, status updated
            ho = Handover.objects.get(project=self.project)
            self.assertTrue(ho.electricity_connected)
            self.assertTrue(ho.gas_connected)
            self.assertTrue(ho.drainage_connected)
            self.assertTrue(ho.water_supply_connected)
            self.assertEqual(ho.satisfaction_rating, 4)
            self.assertEqual(ho.handover_status, 'PENDING_HANDOVER')
            self.assertTrue(ho.front_elevation_ai['is_single_storey'])
            self.assertTrue(ho.front_elevation_ai['roof_completed'])

            # Endpoints expose the ingested records cleanly
            ess_res = self.client.get('/compliance/ess-inspections/')
            self.assertEqual(ess_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(r['houseId'] == 'ING-2026-01' and r['score'] == 90 for r in ess_res.data['data']['results']))

            ho_res = self.client.get('/handover/records/')
            self.assertEqual(ho_res.status_code, status.HTTP_200_OK)
            rec = next((r for r in ho_res.data['data']['results'] if r['case_id'] == 'ING-2026-01'), None)
            self.assertIsNotNone(rec)
            self.assertEqual(rec['handover_status'], 'PENDING_HANDOVER')
            self.assertEqual(rec['satisfaction_rating'], 4)

    def test_ingest_owner_complaints_media_and_resolution_sync(self):
        import os
        from unittest.mock import patch
        from apps.accounts.mobile_ingest import complaint_incident_code, reset_mobile_ingest_throttle
        from apps.compliance.models import SafetyIncident

        reset_mobile_ingest_throttle()
        sample_png_b64 = (
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8'
            '/w8AAgMBgJdN4k0AAAAASUVORK5CYII='
        )
        complaint_uuid = 'a1b2c3d4-e5f6-4789-9012-3456789abcde'
        sb_calls = []

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            sb_calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-ing-1',
                    'project_code': 'ING-2026-01',
                    'status': 'in_progress',
                    'current_phase': 'Foundation',
                    'progress_percent': 25,
                    'project_type': 'NEW_CONSTRUCTION',
                    'assigned_engineer_id': 'sb-eng-hamza',
                    'owner_id': 'sb-owner-1',
                }]
            if method == 'GET' and path.startswith('/rest/v1/complaints?'):
                return [{
                    'id': complaint_uuid,
                    'project_id': 'sb-proj-ing-1',
                    'raised_by': 'sb-owner-1',
                    'category': 'water_leakage',
                    'description': 'Dampness along kitchen wall',
                    'location_text': 'Kitchen North Wall',
                    'priority': 'high',
                    'status': 'submitted',
                    'photo_base64': f'data:image/png;base64,{sample_png_b64}',
                    'photos_json': [],
                    'created_at': '2026-12-06T09:00:00+00:00',
                    'updated_at': '2026-12-06T09:00:00+00:00',
                }]
            if method == 'GET' and path.startswith('/rest/v1/profiles?id=eq.sb-eng-hamza'):
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'full_name': 'Hamza Ali'}]
            if method == 'PATCH' and path.startswith('/rest/v1/complaints?'):
                return [{'id': complaint_uuid, **(payload or {})}]
            if method == 'POST' and path.startswith('/rest/v1/notifications'):
                return [{'id': 'notif-1', **(payload or {})}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.mobile_ingest._supabase_request',
            side_effect=fake_supabase,
        ), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            res_sync = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync.status_code, status.HTTP_200_OK)
            self.assertEqual(res_sync.data['data']['complaints_synced'], 1)

            expected_code = complaint_incident_code(complaint_uuid)
            self.assertLessEqual(len(expected_code), 30)
            inc = SafetyIncident.objects.get(incident_code=expected_code)
            self.assertEqual(inc.status, 'Open')
            self.assertEqual(inc.severity, 'High')
            self.assertIn('Water Leakage', inc.issue_type)
            self.assertIn('Kitchen North Wall', inc.description)

            self.project.refresh_from_db()
            self.assertEqual(self.project.open_safety_issues, 1)
            self.assertEqual(self.project.safety_status, 'Alert')

            list_res = self.client.get('/compliance/incidents/')
            self.assertEqual(list_res.status_code, status.HTTP_200_OK)
            matched_item = next(
                (item for item in list_res.data['data']['results'] if item['id'] == expected_code),
                None,
            )
            self.assertIsNotNone(matched_item)
            self.assertEqual(
                matched_item['photoUrl'],
                f'http://testserver/projects/mobile-media/complaint/{complaint_uuid}/',
            )

            anon = APIClient()
            media_res = anon.get(f'/projects/mobile-media/complaint/{complaint_uuid}/')
            self.assertEqual(media_res.status_code, status.HTTP_200_OK)
            self.assertEqual(media_res['Content-Type'], 'image/png')
            self.assertTrue(media_res.content.startswith(b'\x89PNG'))

            # Admin resolves complaint -> patches Supabase `complaints` and notifies owner
            res_resolve = self.client.post(
                f'/compliance/incidents/{expected_code}/resolve/',
                {'resolution_notes': 'Waterproofing membrane applied and tested.'},
                format='json',
            )
            self.assertEqual(res_resolve.status_code, status.HTTP_200_OK)
            self.assertEqual(res_resolve.data['data']['status'], 'Resolved')

            self.project.refresh_from_db()
            self.assertEqual(self.project.open_safety_issues, 0)
            self.assertEqual(self.project.safety_status, 'Safe')

            patch_calls = [c for c in sb_calls if c[0] == 'PATCH' and '/rest/v1/complaints?' in c[1]]
            self.assertEqual(len(patch_calls), 1)
            self.assertEqual(patch_calls[0][2]['status'], 'resolved')
            self.assertIn('Waterproofing membrane', patch_calls[0][2]['response_text'])

            owner_notifs = [
                c for c in sb_calls
                if c[0] == 'POST' and c[1] == '/rest/v1/notifications' and (c[2] or {}).get('user_id') == 'sb-owner-1'
            ]
            self.assertEqual(len(owner_notifs), 1)
            self.assertEqual(owner_notifs[0][2]['category'], 'complaint_resolved')

            # Normal HSE incident resolved -> notifies assigned engineer
            std_inc = SafetyIncident.objects.create(
                incident_code='INC-9001',
                project=self.project,
                issue_type='Missing Guardrail',
                severity='High',
                status='Open',
                assigned_engineer_name='Hamza Ali',
            )
            res_std = self.client.post(
                f'/compliance/incidents/{std_inc.incident_code}/resolve/',
                {'resolution_notes': 'Guardrail installed.'},
                format='json',
            )
            self.assertEqual(res_std.status_code, status.HTTP_200_OK)
            eng_notifs = [
                c for c in sb_calls
                if c[0] == 'POST' and c[1] == '/rest/v1/notifications' and (c[2] or {}).get('user_id') == 'sb-eng-hamza'
            ]
            self.assertEqual(len(eng_notifs), 1)
            self.assertEqual(eng_notifs[0][2]['category'], 'safety_incident')

    def test_mobile_details_boq_docs_feedback_and_ppe_safety_incident(self):
        import json
        import os
        from unittest.mock import patch
        from apps.accounts.mobile_ingest import reset_mobile_ingest_throttle
        from apps.compliance.models import SafetyIncident

        reset_mobile_ingest_throttle()
        sample_png_b64 = (
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8'
            '/w8AAgMBgJdN4k0AAAAASUVORK5CYII='
        )
        sb_calls = []
        stage_ppe_id = 'ppe-stage-uuid-1'
        stage_noworkers_id = 'ppe-stage-uuid-2'
        doc_uuid = 'doc-plan-uuid-1'

        ai_warning_payload = {
            'schema_version': 'acag_ai_v1',
            'hazards': ['Missing safety helmet / PPE (Advisory)'],
            'severity': 'High',
            'proposed_grade': 'SATISFACTORY',
            'confidence_score': 78.0,
            'stage_match_confidence': 78.0,
            'stage_status': 'VERIFIED',
            'ppe_status': 'PPE_WARNING',
            'workers_detected': 2,
            'compliant_workers': 0,
            'helmets_count': 0,
            'vests_count': 0,
            'missing_helmet_workers': 2,
            'photos': [{'photo_index': 0, 'status': 'VERIFIED', 'detections': []}],
        }
        ai_noworkers_payload = {
            'schema_version': 'acag_ai_v1',
            'hazards': [],
            'severity': 'Low',
            'proposed_grade': 'VERY_GOOD',
            'confidence_score': 82.0,
            'stage_match_confidence': 82.0,
            'stage_status': 'VERIFIED',
            'ppe_status': 'NO_WORKERS_IN_FRAME',
            'workers_detected': 0,
            'missing_helmet_workers': 0,
            'photos': [{'photo_index': 0, 'status': 'VERIFIED', 'detections': []}],
        }

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            sb_calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-ing-1',
                    'project_code': 'ING-2026-01',
                    'status': 'in_progress',
                    'current_phase': 'Foundation',
                    'progress_percent': 14,
                    'project_type': 'UNDER_CONSTRUCTION',
                    'assigned_engineer_id': 'sb-eng-hamza',
                    'owner_user_id': 'sb-owner-1',
                    'construction_area_sqft': 750,
                    'plot_size_label': '5 Marla',
                }]
            if method == 'GET' and path.startswith('/rest/v1/module04_construction_stages?project_id='):
                return [
                    {
                        'id': stage_ppe_id,
                        'project_id': 'sb-proj-ing-1',
                        'stage_no': 1,
                        'stage_name': 'Site Preparation',
                        'description': f'[AI PPE Advisory: PPE_WARNING]\n[AI Payload: {json.dumps(ai_warning_payload)}]',
                        'completed_at': '2026-12-06T10:00:00+00:00',
                        'completed_by': 'sb-eng-hamza',
                    },
                    {
                        'id': stage_noworkers_id,
                        'project_id': 'sb-proj-ing-1',
                        'stage_no': 2,
                        'stage_name': 'Excavation',
                        'description': f'[AI PPE Advisory: NO_WORKERS_IN_FRAME]\n[AI Payload: {json.dumps(ai_noworkers_payload)}]',
                        'completed_at': '2026-12-06T11:00:00+00:00',
                        'completed_by': 'sb-eng-hamza',
                    },
                ]
            if method == 'GET' and path.startswith('/rest/v1/owner_feedback?'):
                return [{
                    'id': 'fb-comment-1',
                    'project_id': 'sb-proj-ing-1',
                    'rating': 5,
                    'category': 'Quality',
                    'comments': 'Excellent supervision and timely completion.',
                    'created_at': '2026-12-06T12:00:00+00:00',
                }]
            if method == 'GET' and path.startswith('/rest/v1/module01_plot_dimensions?'):
                return [{'unit': 'Feet', 'length': 30, 'width': 25, 'total_area': 750, 'geographic_zone': 'Lahore'}]
            if method == 'GET' and path.startswith('/rest/v1/module01_room_requirements?'):
                return [{'bedrooms': 2, 'bathrooms': 2, 'toilets': 1, 'kitchens': 1}]
            if method == 'GET' and path.startswith('/rest/v1/module01_floor_plans?'):
                return [{'option_key': 'plan_a', 'title': 'Plan A — Compact Layout'}]
            if method == 'GET' and path.startswith('/rest/v1/module01_elevation_designs?'):
                return [{'style_key': 'modern', 'title': 'Modern'}]
            if method == 'GET' and path.startswith('/rest/v1/module02_stories?'):
                return [{'project_id': 'sb-proj-ing-1', 'stories_count': 1}]
            if method == 'GET' and path.startswith('/rest/v1/module02_soil_analysis?'):
                return [{'soil_type': 'Clayey Silt', 'bearing_capacity_kn_m2': 140}]
            if method == 'GET' and path.startswith('/rest/v1/module02_foundation_drawing?'):
                return [{'confirmed': True}]
            if method == 'GET' and path.startswith('/rest/v1/module02_structural_frame?'):
                return [{'frame_type': 'RCC Framed Structure'}]
            if method == 'GET' and path.startswith('/rest/v1/module03_material_estimates?'):
                return [{
                    'based_on_plot_area': 750,
                    'based_on_stories': 1,
                    'bricks_qty': 6375,
                    'cement_bags': 375,
                    'steel_tons': 3.0,
                    'sand_units': 1050,
                }]
            if method == 'GET' and f'/rest/v1/project_documents?id=eq.{doc_uuid}' in path:
                return [{
                    'id': doc_uuid,
                    'project_id': 'sb-proj-ing-1',
                    'doc_type': 'plan',
                    'title': 'Approved Structural Plan',
                    'status': 'submitted',
                    'notes': 'Uploaded from mobile',
                    'files_json': [f'data:image/png;base64,{sample_png_b64}'],
                }]
            if method == 'GET' and '/rest/v1/project_documents?' in path and 'doc_type=eq.completion_cert' not in path:
                return [{
                    'id': doc_uuid,
                    'project_id': 'sb-proj-ing-1',
                    'doc_type': 'plan',
                    'title': 'Approved Structural Plan',
                    'status': 'submitted',
                    'notes': 'Uploaded from mobile',
                    'files_json': [f'data:image/png;base64,{sample_png_b64}'],
                    'created_at': '2026-12-06T09:30:00+00:00',
                    'updated_at': '2026-12-06T09:30:00+00:00',
                }]
            if method == 'GET' and path.startswith('/rest/v1/profiles?id=eq.sb-eng-hamza'):
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'full_name': 'Hamza Ali'}]
            if method == 'PATCH' and path.startswith('/rest/v1/project_documents?'):
                return [{'id': doc_uuid, **(payload or {})}]
            if method == 'POST' and path.startswith('/rest/v1/notifications'):
                return [{'id': 'notif-1', **(payload or {})}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.mobile_ingest._supabase_request',
            side_effect=fake_supabase,
        ), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            res_sync = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync.status_code, status.HTTP_200_OK)
            self.assertEqual(res_sync.data['data']['ppe_incidents_created'], 1)

            # Covered area synced from mobile, and PPE warning created exactly 1 SafetyIncident
            self.project.refresh_from_db()
            self.assertEqual(self.project.covered_area_sqft, 750.0)
            self.assertEqual(SafetyIncident.objects.filter(project=self.project).count(), 1)
            ppe_inc = SafetyIncident.objects.get(project=self.project)
            self.assertTrue(ppe_inc.incident_code.startswith('AIPPE-'))
            self.assertEqual(self.project.open_safety_issues, 1)

            # Handover exposes feedback category and comments
            ho_res = self.client.get('/handover/records/')
            self.assertEqual(ho_res.status_code, status.HTTP_200_OK)
            rec = next((r for r in ho_res.data['data']['results'] if r['case_id'] == 'ING-2026-01'), None)
            self.assertIsNotNone(rec)
            self.assertEqual(rec['feedback_category'], 'Quality')
            self.assertEqual(rec['feedback_comments'], 'Excellent supervision and timely completion.')

            # Mobile details endpoint exposes Module 01-03 + BoQ cost + documents + feedback
            det_res = self.client.get(f'/projects/{self.project.id}/mobile-details/')
            self.assertEqual(det_res.status_code, status.HTTP_200_OK)
            det = det_res.data['data']
            self.assertTrue(det['supabase_connected'])
            self.assertGreater(det['module03']['estimated_total_pkr'], 0)
            self.assertEqual(det['module02']['structural_frame'], 'RCC Framed Structure')
            self.assertEqual(det['owner_feedback']['comments'], 'Excellent supervision and timely completion.')
            self.assertEqual(len(det['documents']), 1)

            # Document media proxy serves decoded PNG cleanly
            anon = APIClient()
            media_res = anon.get(f'/projects/mobile-media/document/{doc_uuid}/0/')
            self.assertEqual(media_res.status_code, status.HTTP_200_OK)
            self.assertEqual(media_res['Content-Type'], 'image/png')

            # Approving a mobile plan document marks plans_status COMPLETED and notifies mobile users
            rev_res = self.client.post(
                f'/projects/{self.project.id}/mobile-documents/{doc_uuid}/review/',
                {'decision': 'approved', 'notes': 'Structural drawings verified.'},
                format='json',
            )
            self.assertEqual(rev_res.status_code, status.HTTP_200_OK)
            self.project.refresh_from_db()
            self.assertEqual(self.project.plans_status, 'COMPLETED')
            self.assertTrue(any(c[0] == 'PATCH' and '/rest/v1/project_documents?' in c[1] for c in sb_calls))
            self.assertTrue(any(c[0] == 'POST' and c[1] == '/rest/v1/notifications' and (c[2] or {}).get('category') == 'document_review' for c in sb_calls))

    def test_mobile_created_house_ingest_and_lifecycle_reverse_syncs(self):
        import os
        from unittest.mock import patch
        from apps.accounts.mobile_ingest import reset_mobile_ingest_throttle
        from apps.projects.models import Photo, ProjectMilestone
        from apps.review.models import AIResult

        reset_mobile_ingest_throttle()
        sb_calls = []

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            sb_calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?project_code=eq.ING-2026-01'):
                return [{
                    'id': 'sb-proj-ing-1',
                    'project_code': 'ING-2026-01',
                    'assigned_engineer_id': 'sb-eng-hamza',
                    'owner_user_id': 'sb-owner-1',
                }]
            if method == 'GET' and path.startswith('/rest/v1/projects?project_code=eq.MOB-2026-99'):
                return [{
                    'id': 'sb-proj-mob-99',
                    'project_code': 'MOB-2026-99',
                    'assigned_engineer_id': 'sb-eng-hamza',
                    'owner_user_id': 'sb-owner-1',
                }]
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [
                    {
                        'id': 'sb-proj-ing-1',
                        'project_code': 'ING-2026-01',
                        'status': 'in_progress',
                        'current_phase': 'Site Preparation',
                        'progress_percent': 0,
                        'project_type': 'VACANT_PLOT',
                        'assigned_engineer_id': 'sb-eng-hamza',
                        'owner_user_id': 'sb-owner-1',
                    },
                    {
                        'id': 'sb-proj-mob-99',
                        'project_code': 'MOB-2026-99',
                        'title': 'House #MOB-2026-99',
                        'status': 'in_progress',
                        'current_phase': 'Foundation',
                        'progress_percent': 10,
                        'project_type': 'UNDER_CONSTRUCTION',
                        'assigned_engineer_id': 'sb-eng-hamza',
                        'owner_user_id': 'sb-owner-99',
                        'owner_name': 'Bilal Homeowner',
                        'owner_phone': '+923001112233',
                        'district': 'Multan',
                        'city': 'Multan',
                        'address': 'Plot 99, Multan',
                        'lat': 30.1575,
                        'lng': 71.5249,
                        'construction_area_sqft': 720,
                    },
                ]
            if method == 'GET' and 'id=eq.sb-eng-hamza' in path:
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'full_name': 'Hamza Ali'}]
            if method == 'GET' and 'id=eq.sb-owner-99' in path:
                return [{'id': 'sb-owner-99', 'email': 'bilal.owner@gmail.com', 'full_name': 'Bilal Homeowner', 'cnic': '36302-1234567-1', 'city': 'Multan'}]
            if method == 'GET' and 'email=eq.ingest.eng%40example.com' in path and '/rest/v1/profiles?' in path:
                return [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com', 'role': 'engineer'}]
            if method == 'GET' and path.startswith('/auth/v1/admin/users'):
                return {'users': [{'id': 'sb-eng-hamza', 'email': 'ingest.eng@example.com'}]}
            if method in ('PUT', 'PATCH', 'POST', 'DELETE'):
                return [{'id': 'ok', **(payload or {})}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.mobile_ingest._supabase_request',
            side_effect=fake_supabase,
        ), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            # 1. House created directly in mobile app auto-initializes in Django
            res_sync = self.client.post('/sync/mobile-ingest/', {}, format='json')
            self.assertEqual(res_sync.status_code, status.HTTP_200_OK)
            self.assertEqual(res_sync.data['data']['projects_created'], 1)
            mob_proj = Project.objects.get(case_id='MOB-2026-99')
            self.assertEqual(mob_proj.owner_name, 'Bilal Homeowner')
            self.assertEqual(mob_proj.district, 'Multan')
            self.assertEqual(mob_proj.covered_area_sqft, 720.0)
            self.assertEqual(ProjectMilestone.objects.filter(project=mob_proj).count(), 15)

            # 2. Resolve AI Hazard -> notifies mobile field engineer
            photo = Photo.objects.create(
                project=self.project,
                milestone_no=1,
                image_ref='test/photo.jpg',
                latitude=31.5204,
                longitude=74.3587,
                gps_accuracy_m=5.0,
                captured_at=self.project.created_at,
                uploaded_by=self.fe_user,
            )
            ai_res = AIResult.objects.create(
                photo=photo,
                defects_json={'hazards': ['Crack'], 'resolution_status': 'Pending Review'},
            )
            haz_res = self.client.post(f'/compliance/ai-hazards/{ai_res.id}/resolve/', {}, format='json')
            self.assertEqual(haz_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                c[0] == 'POST' and c[1] == '/rest/v1/notifications' and (c[2] or {}).get('user_id') == 'sb-eng-hamza'
                for c in sb_calls
            ))

            # 3. Manual Compliance Update -> syncs project_modules & notifies mobile users
            comp_res = self.client.patch(
                f'/compliance/projects/{self.project.id}/status/',
                {'plans_status': 'COMPLETED'},
                format='json',
            )
            self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                c[0] == 'PATCH' and '/rest/v1/project_modules?project_id=' in c[1] and (c[2] or {}).get('is_completed') is True
                for c in sb_calls
            ))

            # 4. Deactivate & Reactivate User -> bans/unbans in Supabase Auth + updates profiles.is_active
            deact_res = self.client.delete(f'/users/{self.fe_user.id}/')
            self.assertEqual(deact_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                c[0] == 'PUT' and '/auth/v1/admin/users/sb-eng-hamza' in c[1] and (c[2] or {}).get('ban_duration') == '876000h'
                for c in sb_calls
            ))

            act_res = self.client.post(f'/users/{self.fe_user.id}/activate/', {}, format='json')
            self.assertEqual(act_res.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                c[0] == 'PUT' and '/auth/v1/admin/users/sb-eng-hamza' in c[1] and (c[2] or {}).get('ban_duration') == 'none'
                for c in sb_calls
            ))

            # 5. Deleting a project in Django deletes matching project in Supabase
            del_proj = self.client.delete(f'/projects/{mob_proj.id}/')
            self.assertEqual(del_proj.status_code, status.HTTP_200_OK)
            self.assertTrue(any(
                c[0] == 'DELETE' and '/rest/v1/projects?id=eq.sb-proj-mob-99' in c[1]
                for c in sb_calls
            ))
