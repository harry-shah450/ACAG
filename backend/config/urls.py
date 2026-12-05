from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from drf_yasg import openapi
from drf_yasg.views import get_schema_view
from rest_framework import permissions
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.views import (
    ForgotPasswordRequestView,
    JuniorEngineerDetailView,
    JuniorEngineerListView,
    LoginOTPRequestView,
    LoginOTPVerifyView,
    LoginView,
    LogoutView,
    MeView,
    RegisterUserView,
    ResetPasswordView,
    UserActivateView,
    UserAvailabilityView,
    UserDetailView,
    UserListView,
    VerifyPasswordOTPView,
)

schema_view = get_schema_view(
    openapi.Info(
        title='Vigilant Site API',
        default_version='v1',
        description='ACAG Construction Monitoring System API',
        terms_of_service='https://www.google.com/policies/terms/',
        contact=openapi.Contact(email='2023cs706@student.uet.edu.pk'),
        license=openapi.License(name='BSD License'),
    ),
    public=True,
    permission_classes=(permissions.AllowAny,),
)

urlpatterns = [
    path('admin/', admin.site.urls),

    # Authentication
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/otp/request/', LoginOTPRequestView.as_view(), name='auth-otp-request'),
    path('auth/otp/verify/', LoginOTPVerifyView.as_view(), name='auth-otp-verify'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('auth/me/', MeView.as_view(), name='auth-me'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('auth/forgot-password/', ForgotPasswordRequestView.as_view(), name='auth-forgot-password'),
    path('auth/verify-otp/', VerifyPasswordOTPView.as_view(), name='auth-verify-otp'),
    path('auth/reset-password/', ResetPasswordView.as_view(), name='auth-reset-password'),

    # User management
    path('users/register/', RegisterUserView.as_view(), name='user-register'),
    path('users/check-availability/', UserAvailabilityView.as_view(), name='user-check-availability'),
    path('users/', UserListView.as_view(), name='user-list'),
    path('users/<int:id>/', UserDetailView.as_view(), name='user-detail'),
    path('users/<int:id>/activate/', UserActivateView.as_view(), name='user-activate'),

    # Junior engineers directory (Excel-seeded dashboard data)
    path('engineers/', JuniorEngineerListView.as_view(), name='junior-engineer-list'),
    path('engineers/<int:id>/', JuniorEngineerDetailView.as_view(), name='junior-engineer-detail'),

    # Common (Notifications & Audit Logs) + Core Domain Apps
    path('', include('apps.common.urls')),
    path('', include('apps.projects.urls')),
    path('', include('apps.compliance.urls')),
    path('', include('apps.review.urls')),
    path('', include('apps.handover.urls')),
    path('', include('apps.reports.urls')),

    # API Documentation
    re_path(
        r'^swagger(?P<format>\.json|\.yaml)$',
        schema_view.without_ui(cache_timeout=0),
        name='schema-json',
    ),
    path(
        'swagger/',
        schema_view.with_ui('swagger', cache_timeout=0),
        name='schema-swagger-ui',
    ),
    path(
        'redoc/',
        schema_view.with_ui('redoc', cache_timeout=0),
        name='schema-redoc',
    ),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

admin.site.site_header = 'Vigilant Site Admin'
admin.site.site_title = 'Vigilant Site'
admin.site.index_title = 'ACAG Construction Monitoring'
