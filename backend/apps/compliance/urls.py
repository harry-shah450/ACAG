from django.urls import path

from apps.compliance.portal_views import (
    AIHazardListView,
    AIHazardResolveView,
    ESSInspectionListCreateView,
    SafetyIncidentAssignView,
    SafetyIncidentListCreateView,
    SafetyIncidentResolveView,
)
from apps.compliance.views import (
    ProjectComplianceScoresView,
    ProjectComplianceSummaryView,
    ProjectComplianceTrendView,
    ProjectESSChecksView,
    ProjectHSEChecksView,
    SiteRiskRegisterView,
    UpdateComplianceStatusView,
)

urlpatterns = [
    path('compliance/projects/<int:id>/scores/', ProjectComplianceScoresView.as_view(), name='compliance-scores'),
    path('compliance/projects/<int:id>/hse/', ProjectHSEChecksView.as_view(), name='compliance-hse'),
    path('compliance/projects/<int:id>/ess/', ProjectESSChecksView.as_view(), name='compliance-ess'),
    path('compliance/projects/<int:id>/summary/', ProjectComplianceSummaryView.as_view(), name='compliance-summary'),
    path('compliance/projects/<int:id>/trend/', ProjectComplianceTrendView.as_view(), name='compliance-trend'),
    path('compliance/projects/<int:id>/status/', UpdateComplianceStatusView.as_view(), name='compliance-status'),
    path('compliance/site-risk/', SiteRiskRegisterView.as_view(), name='compliance-site-risk'),
    path('compliance/incidents/', SafetyIncidentListCreateView.as_view(), name='compliance-incidents'),
    path('compliance/incidents/<str:id>/resolve/', SafetyIncidentResolveView.as_view(), name='compliance-incident-resolve'),
    path('compliance/incidents/<str:id>/assign/', SafetyIncidentAssignView.as_view(), name='compliance-incident-assign'),
    path('compliance/ess-inspections/', ESSInspectionListCreateView.as_view(), name='compliance-ess-inspections'),
    path('compliance/ai-hazards/', AIHazardListView.as_view(), name='compliance-ai-hazards'),
    path('compliance/ai-hazards/<int:id>/resolve/', AIHazardResolveView.as_view(), name='compliance-ai-hazard-resolve'),
]
