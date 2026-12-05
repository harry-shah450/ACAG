from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.projects.views import ProjectViewSet
from apps.projects.visit_views import (
    GlobalVisitListCreateView,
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
] + router.urls
