from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import PasswordResetOTP
from apps.common.enums import UserRole

User = get_user_model()


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class ForgotPasswordAPITestCase(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='reset_user',
            email='reset_user@gmail.com',
            password='OldPassword123!',
            role=UserRole.ADMIN,
        )
        self.client = APIClient()

    def test_forgot_password_otp_verify_and_reset_flow(self):
        # 1. Request OTP via email
        res_req = self.client.post(
            '/auth/forgot-password/',
            {'email': 'reset_user@gmail.com'},
            format='json',
        )
        self.assertEqual(res_req.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        otp_line = [line for line in body.splitlines() if 'OTP code is:' in line][0]
        otp = otp_line.split(':')[-1].strip()
        self.assertEqual(len(otp), 6)

        # 2. Wrong OTP is rejected
        res_bad = self.client.post(
            '/auth/verify-otp/',
            {'email': 'reset_user@gmail.com', 'otp': '000000' if otp != '000000' else '111111'},
            format='json',
        )
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Correct OTP returns reset_token
        res_verify = self.client.post(
            '/auth/verify-otp/',
            {'email': 'reset_user@gmail.com', 'otp': otp},
            format='json',
        )
        self.assertEqual(res_verify.status_code, status.HTTP_200_OK)
        reset_token = res_verify.data['data']['reset_token']
        self.assertTrue(reset_token)

        # 4. Mismatched passwords are rejected
        res_mismatch = self.client.post(
            '/auth/reset-password/',
            {
                'email': 'reset_user@gmail.com',
                'reset_token': reset_token,
                'new_password': 'NewPassword123!',
                'confirm_password': 'DifferentPassword123!',
            },
            format='json',
        )
        self.assertEqual(res_mismatch.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Matching passwords save new password
        res_reset = self.client.post(
            '/auth/reset-password/',
            {
                'email': 'reset_user@gmail.com',
                'reset_token': reset_token,
                'new_password': 'NewPassword123!',
                'confirm_password': 'NewPassword123!',
            },
            format='json',
        )
        self.assertEqual(res_reset.status_code, status.HTTP_200_OK)

        # 6. Login works with new password and fails with old password
        res_old_login = self.client.post(
            '/auth/login/',
            {'username': 'reset_user', 'password': 'OldPassword123!'},
            format='json',
        )
        self.assertEqual(res_old_login.status_code, status.HTTP_401_UNAUTHORIZED)

        res_new_login = self.client.post(
            '/auth/login/',
            {'username': 'reset_user', 'password': 'NewPassword123!'},
            format='json',
        )
        self.assertEqual(res_new_login.status_code, status.HTTP_200_OK)

    def test_expired_otp_rejected(self):
        self.client.post('/auth/forgot-password/', {'email': 'reset_user@gmail.com'}, format='json')
        record = PasswordResetOTP.objects.get(user=self.user)
        record.expires_at = timezone.now() - timedelta(minutes=1)
        record.save(update_fields=['expires_at'])

        res = self.client.post(
            '/auth/verify-otp/',
            {'email': 'reset_user@gmail.com', 'otp': '123456'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)





    def test_email_login_and_password_policy(self):
        # Invalid email format rejected
        res_bad = self.client.post(
            '/auth/login/',
            {'email': 'not-an-email', 'password': 'OldPassword123!'},
            format='json',
        )
        self.assertEqual(res_bad.status_code, status.HTTP_401_UNAUTHORIZED)

        # Valid email login succeeds
        res_ok = self.client.post(
            '/auth/login/',
            {'email': 'reset_user@gmail.com', 'password': 'OldPassword123!'},
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', res_ok.data['data'])


class AdminRegistrationAPITestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='perm_admin',
            email='perm_admin@example.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN,
        )
        self.client = APIClient()

    def test_only_admin_role_can_be_registered(self):
        self.client.force_authenticate(user=self.admin)

        res_bad = self.client.post(
            '/users/register/',
            {
                'username': 'bad_role_user',
                'email': 'bad@example.com',
                'password': 'Password123!',
                'role': UserRole.FIELD_ENGINEER,
            },
            format='json',
        )
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        res_sub_bad = self.client.post(
            '/users/register/',
            {
                'username': 'sub_admin_1',
                'email': 'sub1@example.com',
                'password': 'Password123!',
                'role': 'SUB_ADMIN',
                'division': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_sub_bad.status_code, status.HTTP_400_BAD_REQUEST)

        res_ok = self.client.post(
            '/users/register/',
            {
                'username': 'admin_2',
                'email': 'admin2@example.com',
                'password': 'Password123!',
                'role': UserRole.ADMIN,
                'division': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data['data']['role'], UserRole.ADMIN)

    def test_engineer_registration_creates_linked_mobile_account(self):
        from apps.accounts.models import EngineerProfile, JuniorEngineer

        self.client.force_authenticate(user=self.admin)
        res_missing = self.client.post(
            '/engineers/',
            {
                'name': 'Bilal Raza',
                'cnic': '35202-1234567-1',
                'phone': '+923001234567',
                'degree_16': 'Civil Engineering',
                'division': 'Lahore',
                'assigned_district': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)

        res_ok = self.client.post(
            '/engineers/',
            {
                'name': 'Bilal Raza',
                'cnic': '35202-1234567-1',
                'email': 'bilal.eng@gmail.com',
                'phone': '+923001234567',
                'password': 'Password123!',
                'confirm_password': 'Password123!',
                'degree_16': 'Civil Engineering',
                'division': 'Lahore',
                'assigned_district': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        eng_id = res_ok.data['data']['id']
        eng = JuniorEngineer.objects.get(pk=eng_id)
        self.assertIsNotNone(eng.user)
        self.assertEqual(eng.user.role, UserRole.FIELD_ENGINEER)
        self.assertEqual(eng.user.email, 'bilal.eng@gmail.com')
        self.assertTrue(EngineerProfile.objects.filter(user=eng.user).exists())

        res_portal_block = APIClient().post(
            '/auth/login/',
            {'email': 'bilal.eng@gmail.com', 'password': 'Password123!'},
            format='json',
        )
        self.assertEqual(res_portal_block.status_code, status.HTTP_403_FORBIDDEN)

        res_mobile_login = APIClient().post(
            '/auth/login/',
            {'email': 'bilal.eng@gmail.com', 'password': 'Password123!', 'portal': 'mobile'},
            format='json',
        )
        self.assertEqual(res_mobile_login.status_code, status.HTTP_200_OK)
        self.assertEqual(res_mobile_login.data['data']['user']['role'], UserRole.FIELD_ENGINEER)

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_engineer_and_owner_email_otp_direct_login_and_valid_email_check(self):
        from apps.accounts.account_linking import create_linked_mobile_user

        self.client.force_authenticate(user=self.admin)
        # Invalid 16-year degree (non-engineering e.g. MBBS Doctor) is rejected
        res_bad_deg = self.client.post(
            '/engineers/',
            {
                'name': 'Doctor Ali',
                'cnic': '35202-2222223-1',
                'email': 'doctor.ali@gmail.com',
                'phone': '+923002222223',
                'password': 'Password123!',
                'confirm_password': 'Password123!',
                'degree_16': 'MBBS Doctor',
                'division': 'Lahore',
                'assigned_district': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_bad_deg.status_code, status.HTTP_400_BAD_REQUEST)

        from apps.accounts.serializers import JuniorEngineerSerializer
        ser = JuniorEngineerSerializer()
        self.assertEqual(ser.validate_degree_16('Electrical Engineering'), 'Electrical Engineering')
        self.assertEqual(ser.validate_degree_18('M.Sc. Structural Engineering'), 'M.Sc. Structural Engineering')

        # Invalid domain format rejected on engineer creation
        res_bad_email = self.client.post(
            '/engineers/',
            {
                'name': 'Bad Email Eng',
                'cnic': '35202-2222222-1',
                'email': 'bademail@localhost',
                'phone': '+923002222222',
                'password': 'Password123!',
                'confirm_password': 'Password123!',
                'degree_16': 'Civil Engineering',
                'division': 'Lahore',
                'assigned_district': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_bad_email.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid House Owner & Field Engineer registration:
        # 1. Saving sends a professional email (HTML + text) with email & assigned password
        # 2. Logging in with those credentials directly signs in (no OTP / password reset screen)
        mail.outbox.clear()
        eng_res = self.client.post(
            '/engineers/',
            {
                'name': 'Usman Tariq',
                'cnic': '35202-4444444-1',
                'email': 'usman.eng@gmail.com',
                'phone': '+923004444444',
                'password': 'EngPassword123!',
                'confirm_password': 'EngPassword123!',
                'degree_16': 'Electrical Engineering',
                'division': 'Lahore',
                'assigned_district': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(eng_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(mail.outbox), 1)
        eng_mail = mail.outbox[0]
        self.assertEqual(eng_mail.to, ['usman.eng@gmail.com'])
        self.assertIn('usman.eng@gmail.com', eng_mail.body)
        self.assertIn('EngPassword123!', eng_mail.body)
        self.assertTrue(any(alt[1] == 'text/html' and 'EngPassword123!' in alt[0] for alt in eng_mail.alternatives))

        anon = APIClient()
        mail.outbox.clear()
        # Web portal login blocks Engineer credentials
        eng_portal_block = anon.post(
            '/auth/login/',
            {'email': 'usman.eng@gmail.com', 'password': 'EngPassword123!', 'portal': 'admin'},
            format='json',
        )
        self.assertEqual(eng_portal_block.status_code, status.HTTP_403_FORBIDDEN)

        # Mobile login with assigned credentials succeeds directly
        eng_login = anon.post(
            '/auth/login/',
            {'email': 'usman.eng@gmail.com', 'password': 'EngPassword123!', 'portal': 'mobile'},
            format='json',
        )
        self.assertEqual(eng_login.status_code, status.HTTP_200_OK)
        self.assertFalse(eng_login.data['data']['requires_otp'])
        self.assertFalse(eng_login.data['data']['must_change_password'])
        self.assertTrue(eng_login.data['data']['access_token'])
        self.assertEqual(eng_login.data['data']['role'], UserRole.FIELD_ENGINEER)
        self.assertEqual(len(mail.outbox), 0)

        # House registration also emails owner credentials and allows direct mobile login
        mail.outbox.clear()
        proj_res = self.client.post(
            '/projects/',
            {
                'owner_name': 'Valid Owner',
                'owner_cnic': '35202-3333333-1',
                'owner_phone': '+923003333333',
                'owner_email': 'valid.owner@gmail.com',
                'password': 'OwnerPassword123!',
                'confirm_password': 'OwnerPassword123!',
                'division': 'Lahore',
                'district': 'Lahore',
                'address': 'House 12, Lahore',
                'project_type': 'UNDER_CONSTRUCTION',
                'plot_size_marla': 5,
                'covered_area_sqft': 750,
            },
            format='json',
        )
        self.assertEqual(proj_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(mail.outbox), 1)
        owner_mail = mail.outbox[0]
        self.assertEqual(owner_mail.to, ['valid.owner@gmail.com'])
        self.assertIn('valid.owner@gmail.com', owner_mail.body)
        self.assertIn('OwnerPassword123!', owner_mail.body)
        self.assertTrue(any(alt[1] == 'text/html' and 'OwnerPassword123!' in alt[0] for alt in owner_mail.alternatives))

        mail.outbox.clear()
        # Web portal login blocks House Owner credentials
        owner_portal_block = anon.post(
            '/auth/login/',
            {'email': 'valid.owner@gmail.com', 'password': 'OwnerPassword123!', 'portal': 'admin'},
            format='json',
        )
        self.assertEqual(owner_portal_block.status_code, status.HTTP_403_FORBIDDEN)

        owner_login = anon.post(
            '/auth/login/',
            {'email': 'valid.owner@gmail.com', 'password': 'OwnerPassword123!', 'portal': 'mobile'},
            format='json',
        )
        self.assertEqual(owner_login.status_code, status.HTTP_200_OK)
        self.assertFalse(owner_login.data['data']['requires_otp'])
        self.assertFalse(owner_login.data['data']['must_change_password'])
        self.assertTrue(owner_login.data['data']['access_token'])
        self.assertEqual(owner_login.data['data']['role'], UserRole.HOUSE_OWNER)
        self.assertEqual(len(mail.outbox), 0)

    def test_edit_engineer_email_rename_and_active_ban_supabase_sync(self):
        import os
        from unittest.mock import patch
        from apps.accounts.models import JuniorEngineer
        from apps.projects.models import Project, Visit

        self.client.force_authenticate(user=self.admin)
        eng = JuniorEngineer.objects.create(
            sr_no=99,
            name='Ali Raza',
            cnic='35202-7777777-1',
            email='ali.old@gmail.com',
            phone='+923007777777',
            degree_16='Civil Engineering',
            division='Lahore',
            assigned_district='Lahore',
            is_active=True,
        )
        linked = User.objects.create_user(
            username='eng_ali_old',
            email='ali.old@gmail.com',
            password='OldPassword123!',
            first_name='Ali',
            last_name='Raza',
            role=UserRole.FIELD_ENGINEER,
        )
        eng.user = linked
        eng.save(update_fields=['user'])

        proj = Project.objects.create(
            case_id='ENG-EDIT-01',
            owner_name='Test Owner',
            division='Lahore',
            district='Lahore',
            assigned_engineer=linked,
            assigned_junior_engineer=eng,
            assigned_engineer_name='Ali Raza',
        )
        visit = Visit.objects.create(
            project=proj,
            engineer=linked,
            assigned_junior_engineer=eng,
            assigned_engineer_name='Ali Raza',
            visit_no='VST-1',
            visit_type='Inspection',
            stage='Site Preparation',
            visit_date=timezone.now(),
            latitude=31.5204,
            longitude=74.3587,
            progress_pct_reported=0.0,
        )

        sb_calls = []
        current_email = 'ali.old@gmail.com'

        def fake_supabase(url, key, method, path, payload=None, prefer=None):
            nonlocal current_email
            sb_calls.append((method, path, payload))
            if method == 'GET' and '/rest/v1/profiles?' in path:
                if 'id=eq.sb-uid-ali' in path or current_email.replace('@', '%40') in path:
                    return [{'id': 'sb-uid-ali', 'email': current_email, 'role': 'engineer'}]
                return []
            if method == 'GET' and path.startswith('/auth/v1/admin/users'):
                return {'users': [{'id': 'sb-uid-ali', 'email': current_email}]}
            if method == 'PUT' and '/auth/v1/admin/users/sb-uid-ali' in path:
                if payload and payload.get('email'):
                    current_email = payload['email']
                return {'id': 'sb-uid-ali', 'email': current_email, **(payload or {})}
            if method == 'PATCH' and '/rest/v1/profiles?id=eq.sb-uid-ali' in path:
                if payload and payload.get('email'):
                    current_email = payload['email']
                return [{'id': 'sb-uid-ali', **(payload or {})}]
            return []

        env = {
            'MOBILE_SUPABASE_URL': 'https://example.supabase.co',
            'MOBILE_SUPABASE_SERVICE_ROLE_KEY': 'service-role-key',
        }
        with patch.dict(os.environ, env, clear=False), patch(
            'apps.accounts.account_linking._supabase_request',
            side_effect=fake_supabase,
        ):
            # 1. Edit name, rename email, and set Inactive -> renames Auth email & bans user in place
            patch_res = self.client.patch(
                f'/engineers/{eng.id}/',
                {
                    'name': 'Ali Raza Senior',
                    'email': 'ali.new@gmail.com',
                    'is_active': False,
                },
                format='json',
            )
            self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

            proj.refresh_from_db()
            visit.refresh_from_db()
            linked.refresh_from_db()
            self.assertEqual(proj.assigned_engineer_name, 'Ali Raza Senior')
            self.assertEqual(visit.assigned_engineer_name, 'Ali Raza Senior')
            self.assertEqual(linked.email, 'ali.new@gmail.com')
            self.assertFalse(linked.is_active)

            self.assertFalse(any(c[0] == 'POST' and c[1] == '/auth/v1/admin/users' for c in sb_calls))
            self.assertTrue(any(
                c[0] == 'PUT'
                and c[1] == '/auth/v1/admin/users/sb-uid-ali'
                and (c[2] or {}).get('email') == 'ali.new@gmail.com'
                and (c[2] or {}).get('ban_duration') == '876000h'
                for c in sb_calls
            ))
            self.assertTrue(any(
                c[0] == 'PATCH'
                and c[1] == '/rest/v1/profiles?id=eq.sb-uid-ali'
                and (c[2] or {}).get('email') == 'ali.new@gmail.com'
                and (c[2] or {}).get('is_active') is False
                for c in sb_calls
            ))

            # 2. Reactivate via Edit / toggle -> unbans Auth user & restores profiles.is_active
            sb_calls.clear()
            reactivate_res = self.client.patch(
                f'/engineers/{eng.id}/',
                {'is_active': True},
                format='json',
            )
            self.assertEqual(reactivate_res.status_code, status.HTTP_200_OK)
            linked.refresh_from_db()
            self.assertTrue(linked.is_active)
            self.assertTrue(any(
                c[0] == 'PUT'
                and c[1] == '/auth/v1/admin/users/sb-uid-ali'
                and (c[2] or {}).get('ban_duration') == 'none'
                for c in sb_calls
            ))
            self.assertTrue(any(
                c[0] == 'PATCH'
                and c[1] == '/rest/v1/profiles?id=eq.sb-uid-ali'
                and (c[2] or {}).get('is_active') is True
                for c in sb_calls
            ))
