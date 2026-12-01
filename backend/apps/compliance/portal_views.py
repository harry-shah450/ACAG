from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.common.enums import (
    AuditAction,
    ComplianceStatus,
    NotificationPriority,
    NotificationType,
    UserRole,
)
from apps.common.permissions import _sub_admin_has_any_page
from apps.common.responses import error_response, success_response
from apps.common.utils import log_audit
from apps.common.views import create_portal_notification
from apps.compliance.models import ESSInspection, SafetyIncident
from apps.projects.models import Photo, Project
from apps.review.models import AIResult


def _can_edit_compliance(user):
    if not user or not user.is_authenticated:
        return False
    if user.role in (UserRole.ADMIN, UserRole.FIELD_ENGINEER) or user.is_superuser:
        return True
    return _sub_admin_has_any_page(user, {'safety', 'environmental', 'ai-hazards'})


def _format_incident(inc):
    return {
        'id': inc.incident_code,
        'pk': inc.id,
        'projectId': inc.project_id,
        'houseId': inc.project.case_id,
        'houseAddress': inc.project.address or f'{inc.project.district}, {inc.project.division}',
        'issueType': inc.issue_type,
        'severity': inc.severity,
        'status': inc.status,
        'assignedEngineer': inc.assigned_engineer_name or inc.project.assigned_engineer_name or 'Unassigned',
        'description': inc.description,
        'resolutionNotes': inc.resolution_notes,
        'photoUrl': inc.photo_path,
        'reportedDate': inc.reported_date.isoformat() if hasattr(inc.reported_date, 'isoformat') else (str(inc.reported_date) if inc.reported_date else ''),
        'resolvedAt': inc.resolved_at.isoformat() if inc.resolved_at else None,
        'createdAt': inc.created_at.isoformat() if inc.created_at else '',
    }


def _format_ess_inspection(ins):
    return {
        'id': ins.inspection_code,
        'pk': ins.id,
        'projectId': ins.project_id,
        'houseId': ins.project.case_id,
        'ownerName': ins.project.owner_name,
        'ownerPhone': ins.project.owner_phone,
        'district': ins.project.district,
        'contractorMason': ins.contractor_mason,
        'engineerName': ins.engineer_name,
        'stage': ins.stage,
        'inspectionDate': ins.inspection_date.isoformat() if hasattr(ins.inspection_date, 'isoformat') else (str(ins.inspection_date) if ins.inspection_date else ''),
        'answers': ins.answers_json or {},
        'itemRemarks': ins.item_remarks_json or {},
        'yesCount': ins.yes_count,
        'noCount': ins.no_count,
        'naCount': ins.na_count,
        'score': ins.score,
        'status': ins.status,
        'rejectedItems': ins.rejected_items_json or [],
        'generalRemarks': ins.general_remarks,
        'createdAt': ins.created_at.isoformat() if ins.created_at else '',
    }


class SafetyIncidentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        incidents = SafetyIncident.objects.select_related('project').order_by('-created_at')
        data = [_format_incident(inc) for inc in incidents]
        return success_response(data={'results': data, 'count': len(data)})

    def post(self, request):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)

        case_id = request.data.get('house_id') or request.data.get('case_id')
        project_id = request.data.get('project_id')
        project = None
        if project_id:
            project = Project.objects.filter(pk=project_id).first()
        if project is None and case_id:
            project = Project.objects.filter(case_id__iexact=str(case_id)).first()
        if project is None:
            return error_response(
                code='VALIDATION_ERROR',
                message='Valid House ID / Project is required to log a safety incident.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        last_inc = SafetyIncident.objects.order_by('-id').first()
        next_num = (last_inc.id + 1) if last_inc else 1
        code = f'INC-{str(next_num).zfill(4)}'
        while SafetyIncident.objects.filter(incident_code=code).exists():
            next_num += 1
            code = f'INC-{str(next_num).zfill(4)}'

        severity = request.data.get('severity') or 'High'
        issue_type = (request.data.get('issue_type') or request.data.get('issueType') or '').strip()
        if not issue_type:
            return error_response(
                code='VALIDATION_ERROR',
                message='Issue type is required.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        inc = SafetyIncident.objects.create(
            incident_code=code,
            project=project,
            issue_type=issue_type,
            severity=severity,
            status='Open',
            assigned_engineer_name=request.data.get('assigned_engineer') or project.assigned_engineer_name or 'Unassigned',
            description=request.data.get('description') or '',
            photo_path=request.data.get('photo_path') or '',
            reported_by=request.user,
        )

        # Update project safety counters cleanly
        open_cnt = SafetyIncident.objects.filter(project=project, status='Open').count()
        project.open_safety_issues = open_cnt
        project.safety_status = 'Critical' if severity == 'Critical' else 'Alert'
        project.last_safety_inspection = timezone.now().date()
        project.save(update_fields=['open_safety_issues', 'safety_status', 'last_safety_inspection', 'updated_at'])

        log_audit(
            user=request.user,
            action=AuditAction.CREATE,
            entity_type='safety_incident',
            entity_id=inc.id,
            after={'incident_code': inc.incident_code, 'case_id': project.case_id, 'severity': severity},
            request=request,
        )
        create_portal_notification(
            notif_type=NotificationType.QUALITY_ISSUE,
            title=f'HSE Incident ({severity}): {project.case_id}',
            body=f'{issue_type} — {inc.description or "Requires site rectification"}',
            project=project,
            priority=NotificationPriority.HIGH if severity in ('Critical', 'High') else NotificationPriority.MEDIUM,
        )
        return success_response(data=_format_incident(inc), message='Safety incident logged.', status_code=201)


class SafetyIncidentResolveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        inc = SafetyIncident.objects.filter(pk=id).first() if str(id).isdigit() else SafetyIncident.objects.filter(incident_code__iexact=str(id)).first()
        if inc is None:
            return error_response(code='NOT_FOUND', message='Safety incident not found.', status_code=404)

        notes = request.data.get('resolution_notes') or request.data.get('notes') or 'Resolved by administrator.'
        inc.status = 'Resolved'
        inc.resolution_notes = notes
        inc.resolved_at = timezone.now()
        inc.save(update_fields=['status', 'resolution_notes', 'resolved_at'])

        project = inc.project
        open_cnt = SafetyIncident.objects.filter(project=project, status='Open').count()
        project.open_safety_issues = open_cnt
        if open_cnt == 0:
            project.safety_status = 'Safe'
        project.save(update_fields=['open_safety_issues', 'safety_status', 'updated_at'])

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='safety_incident_resolved',
            entity_id=inc.id,
            after={'incident_code': inc.incident_code, 'case_id': project.case_id},
            request=request,
        )
        return success_response(data=_format_incident(inc), message='Safety incident resolved.')


class SafetyIncidentAssignView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        inc = SafetyIncident.objects.filter(pk=id).first() if str(id).isdigit() else SafetyIncident.objects.filter(incident_code__iexact=str(id)).first()
        if inc is None:
            return error_response(code='NOT_FOUND', message='Safety incident not found.', status_code=404)

        eng_name = request.data.get('assigned_engineer') or ''
        inc.assigned_engineer_name = eng_name
        inc.save(update_fields=['assigned_engineer_name'])

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='safety_incident_assign',
            entity_id=inc.id,
            after={'incident_code': inc.incident_code, 'assigned_engineer': eng_name},
            request=request,
        )
        return success_response(data=_format_incident(inc), message='Engineer assigned to incident.')


class ESSInspectionListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        inspections = ESSInspection.objects.select_related('project').order_by('-created_at')
        data = [_format_ess_inspection(ins) for ins in inspections]
        return success_response(data={'results': data, 'count': len(data)})

    def post(self, request):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)

        case_id = request.data.get('house_id') or request.data.get('case_id')
        project_id = request.data.get('project_id')
        project = Project.objects.filter(pk=project_id).first() if project_id else Project.objects.filter(case_id__iexact=str(case_id)).first()
        if project is None:
            return error_response(
                code='VALIDATION_ERROR',
                message='Valid House ID is required for ESS inspection.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if ESSInspection.objects.filter(project=project).exists():
            return error_response(
                code='DUPLICATE_ESS_INSPECTION',
                message=f'ESS checklist has already been filled for {project.case_id}. Duplicate submission is not allowed.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        answers = request.data.get('answers') or {}
        if not isinstance(answers, dict) or len(answers) == 0:
            return error_response(
                code='VALIDATION_ERROR',
                message='Checklist answers are required.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        yes_cnt = sum(1 for v in answers.values() if v == 'YES')
        no_cnt = sum(1 for v in answers.values() if v == 'NO')
        na_cnt = sum(1 for v in answers.values() if v == 'NA')
        applicable = yes_cnt + no_cnt
        score = round((yes_cnt / applicable) * 100) if applicable > 0 else 0
        ins_status = 'DEFECTS_REPORTED' if no_cnt > 0 else 'CLEARED'

        last_ins = ESSInspection.objects.order_by('-id').first()
        next_num = (last_ins.id + 1) if last_ins else 1
        code = f'ESS-{str(next_num).zfill(4)}'
        while ESSInspection.objects.filter(inspection_code=code).exists():
            next_num += 1
            code = f'ESS-{str(next_num).zfill(4)}'

        ins_date = request.data.get('inspection_date') or timezone.now().date().isoformat()
        ins = ESSInspection.objects.create(
            inspection_code=code,
            project=project,
            contractor_mason=request.data.get('contractor_mason') or '',
            engineer_name=request.data.get('engineer_name') or project.assigned_engineer_name or '',
            stage=request.data.get('stage') or project.current_stage or '',
            inspection_date=ins_date,
            answers_json=answers,
            item_remarks_json=request.data.get('item_remarks') or {},
            yes_count=yes_cnt,
            no_count=no_cnt,
            na_count=na_cnt,
            score=score,
            status=ins_status,
            rejected_items_json=request.data.get('rejected_items') or [],
            general_remarks=request.data.get('general_remarks') or '',
            submitted_by=request.user,
        )

        # Update project compliance + site risk flag from real checklist result
        project.environment_status = (
            ComplianceStatus.PENDING if no_cnt > 0 else ComplianceStatus.COMPLETED
        )
        project.site_risk_flag = no_cnt > 0
        project.save(update_fields=['environment_status', 'site_risk_flag', 'updated_at'])

        log_audit(
            user=request.user,
            action=AuditAction.CREATE,
            entity_type='ess_inspection',
            entity_id=ins.id,
            after={'inspection_code': ins.inspection_code, 'case_id': project.case_id, 'score': score},
            request=request,
        )
        create_portal_notification(
            notif_type=NotificationType.RECTIFICATION_ISSUED if no_cnt > 0 else NotificationType.INSPECTION_SCHEDULED,
            title=f'ESS Checklist ({ins_status}): {project.case_id}',
            body=f'Compliance score {score}% ({yes_cnt} Yes, {no_cnt} Rejected).',
            project=project,
            priority=NotificationPriority.HIGH if no_cnt > 0 else NotificationPriority.LOW,
        )

        return success_response(data=_format_ess_inspection(ins), message='ESS inspection saved.', status_code=201)


class AIHazardListView(APIView):
    """Return real AI Vision analysis records from Photo & AIResult tables (zero fake stats)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        total_photos = Photo.objects.count()
        ai_results = AIResult.objects.select_related('photo', 'photo__project').order_by('-processed_at')
        hazards = []
        for res in ai_results:
            proj = res.photo.project
            defects = res.defects_json or {}
            defect_names = defects.get('hazards') or defects.get('labels') or []
            if isinstance(defect_names, list) and defect_names:
                hazard_name = ', '.join(str(x) for x in defect_names)
            elif defects:
                hazard_name = str(defects)
            else:
                hazard_name = 'No Defect Detected'

            is_flagged = bool(defect_names) or res.is_blurred or (res.proposed_grade == 'NOT_SATISFACTORY')
            hazards.append({
                'id': f'AI-{res.id}',
                'pk': res.id,
                'houseId': proj.case_id,
                'projectId': proj.id,
                'hazardName': hazard_name,
                'confidencePct': round(float(res.confidence_score or 0), 1),
                'severity': 'Critical' if res.proposed_grade == 'NOT_SATISFACTORY' else ('High' if is_flagged else 'Low'),
                'status': defects.get('resolution_status') or ('Pending Review' if is_flagged else 'Resolved'),
                'engineerAssigned': proj.assigned_engineer_name or 'Unassigned',
                'detectedAt': res.processed_at.strftime('%Y-%m-%d %H:%M') if res.processed_at else '',
                'photoUrl': res.photo.image_ref or '',
                'boundingBox': defects.get('bounding_box') or '',
                'modelVersion': res.model_version,
            })

        return success_response(
            data={
                'total_photos_audited': total_photos,
                'results': hazards,
                'count': len(hazards),
            }
        )


class AIHazardResolveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        res = get_object_or_404(AIResult, pk=id)
        defects = dict(res.defects_json or {})
        defects['resolution_status'] = 'Resolved'
        defects['resolved_by'] = request.user.username
        res.defects_json = defects
        res.save(update_fields=['defects_json'])
        return success_response(data={'id': f'AI-{res.id}', 'status': 'Resolved'}, message='AI hazard marked resolved.')
