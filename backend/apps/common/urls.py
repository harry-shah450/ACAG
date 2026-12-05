from django.urls import path

from apps.common.views import (
    AuditLogListView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
    SystemSettingsView,
)

urlpatterns = [
    path('notifications/', NotificationListView.as_view(), name='notifications-list'),
    path('notifications/mark-all-read/', NotificationMarkAllReadView.as_view(), name='notifications-mark-all-read'),
    path('notifications/<int:id>/read/', NotificationMarkReadView.as_view(), name='notifications-mark-read'),
    path('audit-logs/', AuditLogListView.as_view(), name='audit-logs-list'),
    path('auth/system-settings/', SystemSettingsView.as_view(), name='system-settings'),
]
