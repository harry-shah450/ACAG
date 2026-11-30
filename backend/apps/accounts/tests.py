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





    def test_gmail_login_and_non_gmail_rejection(self):
        # Non-gmail login rejected
        res_bad = self.client.post(
            '/auth/login/',
            {'email': 'reset_user@yahoo.com', 'password': 'OldPassword123!'},
            format='json',
        )
        self.assertEqual(res_bad.status_code, status.HTTP_401_UNAUTHORIZED)

        # Non-gmail forgot password rejected
        res_fp_bad = self.client.post(
            '/auth/forgot-password/',
            {'email': 'reset_user@yahoo.com'},
            format='json',
        )
        self.assertEqual(res_fp_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid gmail login succeeds
        res_ok = self.client.post(
            '/auth/login/',
            {'email': 'reset_user@gmail.com', 'password': 'OldPassword123!'},
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', res_ok.data['data'])


class RolesAndPagePermissionsAPITestCase(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='perm_admin',
            email='perm_admin@example.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN,
        )
        self.client = APIClient()

    def test_only_admin_and_sub_admin_can_be_registered(self):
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

        res_ok = self.client.post(
            '/users/register/',
            {
                'username': 'sub_admin_1',
                'email': 'sub1@example.com',
                'password': 'Password123!',
                'role': UserRole.SUB_ADMIN,
                'division': 'Lahore',
            },
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data['data']['role'], UserRole.SUB_ADMIN)

    def test_sub_admin_permissions_configured_by_admin(self):
        sub_admin = User.objects.create_user(
            username='sub_admin_perm',
            email='subperm@example.com',
            password='Password123!',
            role=UserRole.SUB_ADMIN,
        )

        # Sub-Admin cannot modify role permissions
        self.client.force_authenticate(user=sub_admin)
        res_forbidden = self.client.patch(
            '/auth/role-permissions/',
            {'allowed_pages': ['dashboard', 'users']},
            format='json',
        )
        self.assertEqual(res_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Admin restricts Sub-Admin to only houses and safety
        self.client.force_authenticate(user=self.admin)
        res_update = self.client.patch(
            '/auth/role-permissions/',
            {'allowed_pages': ['houses', 'safety']},
            format='json',
        )
        self.assertEqual(res_update.status_code, status.HTTP_200_OK)
        self.assertEqual(res_update.data['data']['roles']['SUB_ADMIN'], ['houses', 'safety'])

        # Sub-Admin /auth/me/ reflects only the allowed pages
        self.client.force_authenticate(user=sub_admin)
        res_me = self.client.get('/auth/me/')
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertEqual(res_me.data['data']['allowed_pages'], ['houses', 'safety'])
