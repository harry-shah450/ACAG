from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.enums import ComplianceStatus, HSECheckAnswer, HSECheckItem, ProjectType, QualityGrade, UserRole, VisitNo
from apps.compliance.models import ESSCheck, HSECheck
from apps.compliance.services import ComplianceService
from apps.projects.models import Photo, Project, Visit
from apps.review.models import AIResult

User = get_user_model()


class ComplianceAPITestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='comp_admin',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.field_engineer = User.objects.create_user(
            username='comp_fe',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.project = Project.objects.create(
            case_id='COMP-0001',
            owner_name='Compliance Owner',
            owner_phone='+923000000000',
            owner_cnic_hash='hash_comp_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1500.0,
            loan_approved=3000000.0,
            loan_disbursed=1000000.0,
            assigned_engineer=self.field_engineer,
        )
        self.visit1 = Visit.objects.create(
            project=self.project,
            engineer=self.field_engineer,
            visit_no=VisitNo.ONE,
            visit_date=timezone.now(),
            latitude=31.5,
            longitude=74.3,
            progress_pct_reported=10.0,
            engineer_remarks='Visit 1 remarks',
        )

        self.client = APIClient()

    def test_hse_score_calculation(self):
        # 4 Yes, 1 No, 1 NA -> 4/5 = 80.0%
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.PPE_WORN, answer=HSECheckAnswer.YES)
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.DUST_MASKS_USED, answer=HSECheckAnswer.YES)
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.DRINKING_WATER_AVAILABLE, answer=HSECheckAnswer.YES)
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.NO_CHILD_LABOUR, answer=HSECheckAnswer.YES)
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.NO_INJURIES, answer=HSECheckAnswer.NO)
        HSECheck.objects.create(visit=self.visit1, item_key=HSECheckItem.DEBRIS_DISPOSED_PROPERLY, answer=HSECheckAnswer.NA)

        res = ComplianceService.calculate_hse_score(self.visit1.id)
        self.assertEqual(res['score'], 80.0)
        self.assertEqual(res['total_items'], 6)
        self.assertEqual(res['compliant_items'], 4)
        self.assertEqual(res['applicable_items'], 5)

    def test_ess_score_and_site_risk_flag_trigger(self):
        # 1 adverse item (trees_requiring_permission=True) -> score 75.0%, site_risk_flag=True
        ess = ESSCheck.objects.create(
            visit=self.visit1,
            trees_requiring_permission=True,
            near_settlements=False,
            near_drainage_nullah=False,
            blocks_right_of_way=False,
        )

        score_res = ComplianceService.calculate_ess_score(self.visit1.id)
        self.assertEqual(score_res['score'], 75.0)

        # Refresh project to check site_risk_flag updated by signal
        self.project.refresh_from_db()
        self.assertTrue(self.project.site_risk_flag)

        # Create visit 2 with all favorable items -> site_risk_flag should clear back to False
        visit2 = Visit.objects.create(
            project=self.project,
            engineer=self.field_engineer,
            visit_no=VisitNo.TWO,
            visit_date=timezone.now(),
            latitude=31.5,
            longitude=74.3,
            progress_pct_reported=20.0,
        )
        ESSCheck.objects.create(
            visit=visit2,
            trees_requiring_permission=False,
            near_settlements=False,
            near_drainage_nullah=False,
            blocks_right_of_way=False,
        )
        self.project.refresh_from_db()
        self.assertFalse(self.project.site_risk_flag)

    def test_submit_hse_checklist_endpoint(self):
        self.client.force_authenticate(user=self.field_engineer)
        url = f'/compliance/projects/{self.project.id}/hse/'

        payload = {
            'visit_id': self.visit1.id,
            'items': [
                {'item_key': HSECheckItem.PPE_WORN, 'answer': 'yes', 'remarks': 'PPE checked'},
                {'item_key': HSECheckItem.DUST_MASKS_USED, 'answer': 'yes'},
            ],
            'photo_path': '/media/hse1.jpg',
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'success')
        self.assertEqual(res.data['data']['hse_score']['score'], 100.0)

    def test_submit_ess_checklist_endpoint(self):
        self.client.force_authenticate(user=self.field_engineer)
        url = f'/compliance/projects/{self.project.id}/ess/'

        payload = {
            'visit_id': self.visit1.id,
            'trees_requiring_permission': False,
            'near_settlements': True,
            'near_drainage_nullah': False,
            'blocks_right_of_way': False,
            'remarks': 'Near settlement warning',
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['data']['site_risk_flag'])

    def test_compliance_summary_and_trend(self):
        self.client.force_authenticate(user=self.admin)

        # Submit ESS check for visit 1
        ESSCheck.objects.create(
            visit=self.visit1,
            trees_requiring_permission=False,
            near_settlements=False,
            near_drainage_nullah=False,
            blocks_right_of_way=False,
        )

        # Summary
        summary_res = self.client.get(f'/compliance/projects/{self.project.id}/summary/')
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data['data']['ess_score'], 100.0)

        # Trend
        trend_res = self.client.get(f'/compliance/projects/{self.project.id}/trend/')
        self.assertEqual(trend_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(trend_res.data['data']), 1)

    def test_site_risk_register_view(self):
        self.client.force_authenticate(user=self.admin)

        # Flag project via adverse ESS check
        ESSCheck.objects.create(
            visit=self.visit1,
            trees_requiring_permission=True,
            near_settlements=False,
            near_drainage_nullah=False,
            blocks_right_of_way=False,
        )

        res = self.client.get('/compliance/site-risk/?division=Lahore')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data['data']), 1)
        self.assertIn('trees_requiring_permission', res.data['data'][0]['failed_items'])

    def test_ai_hazard_compliant_helmet_not_flagged_and_mobile_boxes_extracted(self):
        self.client.force_authenticate(user=self.admin)

        photo_ok = Photo.objects.create(
            project=self.project,
            milestone_no=1,
            image_ref='https://storage.vigilant.com/ok.jpg',
            latitude=31.5,
            longitude=74.3,
            gps_accuracy_m=4.0,
            captured_at=timezone.now(),
            uploaded_by=self.field_engineer,
        )
        AIResult.objects.create(
            photo=photo_ok,
            confidence_score=94.0,
            proposed_grade=QualityGrade.GOOD,
            defects_json={
                'labels': ['Worker', 'Helmet', 'Safety-Vest'],
                'hazards': [],
                'photos': [
                    {
                        'detections': [
                            {
                                'class_name': 'Helmet',
                                'bbox_normalized': [0.12, 0.22, 0.18, 0.15],
                                'confidence': 0.91,
                            }
                        ]
                    }
                ],
                'ppe_detections': [
                    {
                        'class_name': 'Worker',
                        'bbox_normalized': [0.05, 0.1, 0.4, 0.7],
                        'confidence': 0.89,
                    }
                ],
            },
        )

        photo_bad = Photo.objects.create(
            project=self.project,
            milestone_no=2,
            image_ref='https://storage.vigilant.com/bad.jpg',
            latitude=31.5,
            longitude=74.3,
            gps_accuracy_m=4.0,
            captured_at=timezone.now(),
            uploaded_by=self.field_engineer,
        )
        AIResult.objects.create(
            photo=photo_bad,
            confidence_score=87.5,
            proposed_grade=QualityGrade.NOT_SATISFACTORY,
            defects_json={
                'labels': ['Worker'],
                'hazards': ['missing_helmet'],
                'photos': [
                    {
                        'detections': [
                            {
                                'class_name': 'crack',
                                'bbox_normalized': [0.25, 0.3, 0.35, 0.2],
                                'confidence': 0.88,
                            }
                        ]
                    }
                ],
                'ppe_detections': [
                    {
                        'class_name': 'no-helmet',
                        'bbox_normalized': [0.4, 0.1, 0.2, 0.25],
                        'confidence': 0.86,
                    }
                ],
            },
        )

        res = self.client.get('/compliance/ai-hazards/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['data']['results']
        by_url = {item['photoUrl']: item for item in results}

        ok_item = by_url['https://storage.vigilant.com/ok.jpg']
        self.assertEqual(ok_item['hazardName'], 'No Defect Detected')
        self.assertEqual(ok_item['labels'], [])
        self.assertEqual(ok_item['status'], 'Resolved')
        self.assertEqual(len(ok_item['boundingBoxes']), 1)
        self.assertEqual(ok_item['boundingBoxes'][0]['label'], 'Helmet')
        self.assertEqual(ok_item['boundingBoxes'][0]['x'], 0.12)

        bad_item = by_url['https://storage.vigilant.com/bad.jpg']
        self.assertEqual(bad_item['status'], 'Pending Review')
        self.assertIn('Missing safety helmet / PPE (Advisory)', bad_item['labels'])
        self.assertIn('Crack', bad_item['labels'])
        self.assertEqual(len(bad_item['boundingBoxes']), 2)
        box_labels = [b['label'] for b in bad_item['boundingBoxes']]
        self.assertIn('Crack', box_labels)
        self.assertIn('Missing safety helmet / PPE (Advisory)', box_labels)


class SafetyIncidentSupabaseAlertTestCase(TestCase):
    def setUp(self):
        from apps.accounts.models import JuniorEngineer

        self.admin = User.objects.create_user(
            username='inc_admin',
            email='inc_admin@example.com',
            password='password123',
            role=UserRole.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.fe_user = User.objects.create_user(
            username='inc_fe',
            email='ali.eng@example.com',
            first_name='Ali',
            last_name='Raza',
            password='password123',
            role=UserRole.FIELD_ENGINEER,
        )
        self.other_je = JuniorEngineer.objects.create(
            sr_no=9901,
            name='Sara Khan',
            cnic='35202-9901001-1',
            email='sara.eng@example.com',
            division='Lahore',
        )
        self.project = Project.objects.create(
            case_id='HSE-2026-01',
            owner_name='Tariq Mahmood',
            owner_phone='+923001112233',
            owner_cnic_hash='hash_hse_owner',
            division='Lahore',
            district='Lahore',
            tehsil='Model Town',
            latitude=31.5,
            longitude=74.3,
            project_type=ProjectType.UNDER_CONSTRUCTION,
            plot_size_marla=5.0,
            covered_area_sqft=1500.0,
            loan_approved=3000000.0,
            loan_disbursed=1000000.0,
            assigned_engineer=self.fe_user,
            assigned_engineer_name='Ali Raza',
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_create_and_assign_incident_pushes_supabase_notifications(self):
        import os
        from unittest.mock import patch

        calls = []

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            calls.append((method, path, payload))
            if method == 'GET' and path.startswith('/rest/v1/projects?'):
                return [{
                    'id': 'sb-proj-uuid-1',
                    'project_code': 'HSE-2026-01',
                    'assigned_engineer_id': 'sb-eng-ali',
                    'owner_user_id': 'sb-owner-1',
                }]
            if method == 'GET' and 'ali.eng%40example.com' in path:
                return [{'id': 'sb-eng-ali', 'email': 'ali.eng@example.com', 'role': 'engineer'}]
            if method == 'GET' and 'sara.eng%40example.com' in path:
                return [{'id': 'sb-eng-sara', 'email': 'sara.eng@example.com', 'role': 'engineer'}]
            if method == 'POST' and path == '/rest/v1/notifications':
                return [{'id': 'notif-1', **(payload or {})}]
            return None

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            res_create = self.client.post(
                '/compliance/incidents/',
                {
                    'project_id': self.project.id,
                    'issue_type': 'Missing safety helmet / PPE (Advisory)',
                    'severity': 'High',
                    'assigned_engineer': 'Ali Raza',
                    'description': 'Workers observed without helmets on slab.',
                },
                format='json',
            )
            self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)

            post_calls = [c for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(post_calls), 1)
            notif = post_calls[0][2]
            self.assertEqual(notif['user_id'], 'sb-eng-ali')
            self.assertEqual(notif['project_id'], 'sb-proj-uuid-1')
            self.assertEqual(notif['type'], 'warning')
            self.assertEqual(notif['category'], 'safety_incident')
            self.assertFalse(notif['is_read'])
            self.assertIn('HSE-2026-01', notif['title'])
            self.assertIn('Workers observed without helmets on slab.', notif['body'])

            inc_pk = res_create.data['data']['pk']
            calls.clear()
            res_assign = self.client.post(
                f'/compliance/incidents/{inc_pk}/assign/',
                {'assigned_engineer': 'Sara Khan'},
                format='json',
            )
            self.assertEqual(res_assign.status_code, status.HTTP_200_OK)

            assign_posts = [c for c in calls if c[0] == 'POST' and c[1] == '/rest/v1/notifications']
            self.assertEqual(len(assign_posts), 1)
            assign_notif = assign_posts[0][2]
            self.assertEqual(assign_notif['user_id'], 'sb-eng-sara')
            self.assertEqual(assign_notif['project_id'], 'sb-proj-uuid-1')
            self.assertEqual(assign_notif['type'], 'warning')
            self.assertEqual(assign_notif['category'], 'safety_incident')
            self.assertIn('Assigned', assign_notif['title'])

    def test_incident_create_succeeds_even_when_supabase_fails(self):
        import os
        from unittest.mock import patch

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=RuntimeError('Supabase timeout'),
        ):
            res = self.client.post(
                '/compliance/incidents/',
                {
                    'project_id': self.project.id,
                    'issue_type': 'Structural Crack',
                    'severity': 'Critical',
                    'description': 'Wall crack detected.',
                },
                format='json',
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
