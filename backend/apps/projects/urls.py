from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.projects.views import ProjectViewSet
from apps.projects.visit_views import (
    GlobalVisitListCreateView,
    MobileIngestSyncView,
    MobileMediaView,
    VisitApproveView,
    VisitReInspectView,
)

router = DefaultRouter()
router.register(r'projects', ProjectViewSet, basename='project')
router.register(r'houses', ProjectViewSet, basename='house')

urlpatterns = [
    path('visits/', GlobalVisitListCreateView.as_view(), name='global-visit-list-create'),
    path('visits/<int:id>/approve/', VisitApproveView.as_view(), name='visit-approve'),
    path('visits/<int:id>/re-inspect/', VisitReInspectView.as_view(), name='visit-reinspect'),
    path('sync/mobile-ingest/', MobileIngestSyncView.as_view(), name='mobile-ingest-sync'),
    path(
        'projects/mobile-media/stage/<str:stage_id>/<int:index>/',
        MobileMediaView.as_view(),
        name='mobile-stage-media',
    ),
    path(
        'projects/mobile-media/image/<str:image_id>/',
        MobileMediaView.as_view(),
        name='mobile-project-image-media',
    ),
    path(
        'projects/mobile-media/complaint/<str:complaint_id>/',
        MobileMediaView.as_view(),
        name='mobile-complaint-media',
    ),
    path(
        'projects/mobile-media/document/<str:doc_id>/<int:index>/',
        MobileMediaView.as_view(),
        name='mobile-document-media',
    ),
] + router.urls
