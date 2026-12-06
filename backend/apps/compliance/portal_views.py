import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.account_linking import (
    sync_supabase_ai_hazard_resolution,
    sync_supabase_safety_incident_alert,
    sync_supabase_safety_incident_resolution,
)
from apps.accounts.mobile_ingest import build_mobile_media_url, maybe_sync_mobile_ingest
from apps.common.enums import (
    AuditAction,
    ComplianceStatus,
    NotificationPriority,
    NotificationType,
    UserRole,
)
from apps.common.models import SystemSettings
from apps.common.responses import error_response, success_response
from apps.common.utils import format_local_dt, log_audit
from apps.common.views import create_portal_notification
from apps.compliance.models import ESSInspection, SafetyIncident
from apps.projects.models import Photo, Project
from apps.review.models import AIResult


def _can_edit_compliance(user):
    if not user or not user.is_authenticated:
        return False
    return user.role in (UserRole.ADMIN, UserRole.FIELD_ENGINEER) or user.is_superuser


def _format_incident(inc, request=None):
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
        'photoUrl': build_mobile_media_url(inc.photo_path, request=request),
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
        maybe_sync_mobile_ingest()
        incidents = SafetyIncident.objects.select_related('project').order_by('-created_at')
        data = [_format_incident(inc, request=request) for inc in incidents]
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
        sync_supabase_safety_incident_alert(inc, event='created')

        if severity == 'Critical' and SystemSettings.get_solo().email_on_critical_safety_hazard:
            User = get_user_model()
            admin_emails = list(
                User.objects.filter(Q(role=UserRole.ADMIN) | Q(is_superuser=True), is_active=True)
                .exclude(email='')
                .values_list('email', flat=True)
                .distinct()
            )
            if admin_emails:
                try:
                    send_mail(
                        subject=f'[ACAG CRITICAL SAFETY HAZARD] {project.case_id} — {issue_type}',
                        message=(
                            f'Critical Site Safety Hazard Alert\n\n'
                            f'House / Case ID: {project.case_id}\n'
                            f'Owner: {project.owner_name} ({project.division} / {project.district})\n'
                            f'Incident Code: {inc.incident_code}\n'
                            f'Issue Type: {issue_type}\n'
                            f'Severity: {severity}\n'
                            f'Assigned Engineer: {inc.assigned_engineer_name}\n'
                            f'Description: {inc.description or "Requires immediate site rectification"}\n'
                        ),
                        from_email=settings.DEFAULT_FROM_EMAIL,
                        recipient_list=admin_emails,
                        fail_silently=False,
                    )
                except Exception as exc:
                    logging.getLogger(__name__).warning('Critical hazard email dispatch failed cleanly: %s', exc)

        return success_response(data=_format_incident(inc, request=request), message='Safety incident logged.', status_code=201)


class SafetyIncidentResolveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        qs = SafetyIncident.objects.select_related(
            'project', 'project__assigned_engineer', 'project__assigned_junior_engineer'
        )
        inc = qs.filter(pk=id).first() if str(id).isdigit() else qs.filter(incident_code__iexact=str(id)).first()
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
        sync_supabase_safety_incident_resolution(inc)
        return success_response(data=_format_incident(inc, request=request), message='Safety incident resolved.')


class SafetyIncidentAssignView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_edit_compliance(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        qs = SafetyIncident.objects.select_related(
            'project', 'project__assigned_engineer', 'project__assigned_junior_engineer'
        )
        inc = qs.filter(pk=id).first() if str(id).isdigit() else qs.filter(incident_code__iexact=str(id)).first()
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
        sync_supabase_safety_incident_alert(inc, event='assigned')
        return success_response(data=_format_incident(inc, request=request), message='Engineer assigned to incident.')


class ESSInspectionListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        maybe_sync_mobile_ingest()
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


_CANONICAL_AI_LABELS = (
    ('non_construction', 'Non-Construction Photo'),
    ('non construction', 'Non-Construction Photo'),
    ('irrelevant', 'Non-Construction Photo'),
    ('duplicate', 'Duplicate Photo Alert'),
    ('covered_lens', 'Dark / Covered Lens Photo'),
    ('dark', 'Dark / Covered Lens Photo'),
    ('blurry', 'Blurry Site Photo'),
    ('blur', 'Blurry Site Photo'),
    ('stage_mismatch', 'Stage Mismatch Flag'),
    ('stage mismatch', 'Stage Mismatch Flag'),
    ('spall', 'Spallation'),
    ('rebar', 'Spallation'),
    ('crack', 'Crack'),
    ('missing_helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('missing helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('no_helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('no-helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('no helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('without_helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('without helmet', 'Missing safety helmet / PPE (Advisory)'),
    ('missing_ppe', 'Missing safety helmet / PPE (Advisory)'),
    ('missing ppe', 'Missing safety helmet / PPE (Advisory)'),
    ('no_ppe', 'Missing safety helmet / PPE (Advisory)'),
    ('no-ppe', 'Missing safety helmet / PPE (Advisory)'),
    ('ppe_warning', 'Missing safety helmet / PPE (Advisory)'),
    ('ppe warning', 'Missing safety helmet / PPE (Advisory)'),
    ('ppe_violation', 'Missing safety helmet / PPE (Advisory)'),
    ('ppe violation', 'Missing safety helmet / PPE (Advisory)'),
    ('ppe non-compliance', 'Missing safety helmet / PPE (Advisory)'),
)

_BENIGN_AI_LABELS = {
    'worker',
    'workers',
    'person',
    'helmet',
    'helmets',
    'hard hat',
    'hard_hat',
    'hardhat',
    'safety-vest',
    'safety_vest',
    'safety vest',
    'vest',
    'ppe_compliant',
    'compliant',
    'none',
    'no defect',
    'no_defect',
    'no defect detected',
    'ok',
    'normal',
}


def _is_benign_ai_label(raw_label):
    text = str(raw_label or '').strip().lower()
    if not text:
        return True
    return text in _BENIGN_AI_LABELS


def _normalize_ai_label(raw_label, from_hazards=False):
    text = str(raw_label or '').strip()
    if not text:
        return ''
    low = text.lower()
    for token, canonical in _CANONICAL_AI_LABELS:
        if token in low:
            return canonical
    if from_hazards and ('helmet' in low or 'ppe' in low):
        return 'Missing safety helmet / PPE (Advisory)'
    return text


def _coerce_box(raw_box, default_label='', default_conf=None):
    if isinstance(raw_box, str):
        stripped = raw_box.strip()
        if stripped.startswith('[') or stripped.startswith('{'):
            import json
            try:
                raw_box = json.loads(stripped)
            except Exception:
                raw_box = [s.strip() for s in stripped.split(',')]
        else:
            raw_box = [s.strip() for s in stripped.split(',') if s.strip()]

    x = y = w = h = None
    label = default_label
    conf = default_conf

    if isinstance(raw_box, dict):
        raw_lbl = raw_box.get('label') or raw_box.get('class_name') or raw_box.get('class') or default_label
        norm_lbl = _normalize_ai_label(raw_lbl)
        conf_val = raw_box.get('confidence', default_conf)
        inner = raw_box.get('bbox') or raw_box.get('bbox_normalized') or raw_box.get('box')
        if inner is not None:
            return _coerce_box(
                inner,
                default_label=norm_lbl,
                default_conf=conf_val,
            )
        x = raw_box.get('x')
        y = raw_box.get('y')
        w = raw_box.get('w', raw_box.get('width'))
        h = raw_box.get('h', raw_box.get('height'))
        label = norm_lbl
        conf = conf_val
    elif isinstance(raw_box, (list, tuple)) and len(raw_box) >= 4:
        x, y, w, h = raw_box[0], raw_box[1], raw_box[2], raw_box[3]

    try:
        fx, fy, fw, fh = float(x), float(y), float(w), float(h)
    except (TypeError, ValueError):
        return None
    if fw <= 0 or fh <= 0:
        return None
    return {
        'x': round(max(0.0, min(1.0, fx)), 4),
        'y': round(max(0.0, min(1.0, fy)), 4),
        'w': round(max(0.0, min(1.0, fw)), 4),
        'h': round(max(0.0, min(1.0, fh)), 4),
        'label': label,
        'confidence': round(float(conf), 2) if conf is not None else None,
    }


def _extract_bounding_boxes(defects, fallback_label='', include_ppe=False):
    boxes = []
    keys = ['detections', 'bounding_boxes', 'boxes', 'bboxes']
    if include_ppe:
        keys.append('ppe_detections')
    for key in keys:
        items = defects.get(key)
        if isinstance(items, list):
            for item in items:
                coerced = _coerce_box(item, default_label=fallback_label)
                if coerced:
                    boxes.append(coerced)

    # Mobile payload stores per-photo detection arrays inside defects['photos']
    photos = defects.get('photos')
    if isinstance(photos, list):
        photo_keys = ['detections', 'bounding_boxes', 'boxes', 'bboxes']
        if include_ppe:
            photo_keys.append('ppe_detections')
        for ph in photos:
            if not isinstance(ph, dict):
                continue
            for pkey in photo_keys:
                pitems = ph.get(pkey)
                if isinstance(pitems, list):
                    for item in pitems:
                        coerced = _coerce_box(item, default_label=fallback_label)
                        if coerced:
                            boxes.append(coerced)

    single = defects.get('bounding_box') or defects.get('bbox') or defects.get('bbox_normalized')
    if single:
        coerced = _coerce_box(single, default_label=fallback_label)
        if coerced:
            boxes.append(coerced)
    return boxes


class AIHazardListView(APIView):
    """Return real AI Vision analysis records from Photo & AIResult tables (zero fake stats)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        maybe_sync_mobile_ingest()
        total_photos = Photo.objects.count()
        ai_results = AIResult.objects.select_related('photo', 'photo__project').order_by('-processed_at')
        hazards = []
        for res in ai_results:
            proj = res.photo.project
            defects = res.defects_json or {}

            raw_labels = []
            raw_hazard_entries = []

            def _collect_items(val, target):
                if isinstance(val, list):
                    target.extend(val)
                elif isinstance(val, str) and val.strip():
                    target.append(val.strip())

            _collect_items(defects.get('hazards'), raw_hazard_entries)
            _collect_items(defects.get('labels'), raw_labels)

            if isinstance(defects.get('detections'), list):
                for det in defects['detections']:
                    if isinstance(det, dict):
                        det_lbl = det.get('label') or det.get('class_name') or det.get('class')
                        if det_lbl:
                            raw_labels.append(det_lbl)

            if isinstance(defects.get('photos'), list):
                for ph in defects['photos']:
                    if not isinstance(ph, dict):
                        continue
                    _collect_items(ph.get('hazards'), raw_hazard_entries)
                    _collect_items(ph.get('labels'), raw_labels)
                    if isinstance(ph.get('detections'), list):
                        for det in ph['detections']:
                            if isinstance(det, dict):
                                det_lbl = det.get('label') or det.get('class_name') or det.get('class')
                                if det_lbl:
                                    raw_labels.append(det_lbl)
                    if isinstance(ph.get('ppe_detections'), list):
                        for det in ph['ppe_detections']:
                            if isinstance(det, dict):
                                det_lbl = det.get('label') or det.get('class_name') or det.get('class')
                                if det_lbl and not _is_benign_ai_label(det_lbl):
                                    raw_labels.append(det_lbl)

            if isinstance(defects.get('ppe_detections'), list):
                for det in defects['ppe_detections']:
                    if isinstance(det, dict):
                        det_lbl = det.get('label') or det.get('class_name') or det.get('class')
                        if det_lbl and not _is_benign_ai_label(det_lbl):
                            raw_labels.append(det_lbl)

            if res.is_blurred:
                raw_hazard_entries.append('Blurry Site Photo')
            if res.duplicate_of_photo_id:
                raw_hazard_entries.append('Duplicate Photo Alert')
            if defects.get('stage_mismatch'):
                raw_hazard_entries.append('Stage Mismatch Flag')
            if defects.get('dark') or defects.get('covered_lens'):
                raw_hazard_entries.append('Dark / Covered Lens Photo')
            if defects.get('non_construction'):
                raw_hazard_entries.append('Non-Construction Photo')

            normalized_labels = []
            for lbl in raw_hazard_entries:
                norm = _normalize_ai_label(lbl, from_hazards=True)
                if norm and norm not in normalized_labels:
                    normalized_labels.append(norm)

            for lbl in raw_labels:
                if _is_benign_ai_label(lbl):
                    continue
                norm = _normalize_ai_label(lbl, from_hazards=False)
                if norm and norm not in normalized_labels:
                    normalized_labels.append(norm)

            if normalized_labels:
                hazard_name = ', '.join(normalized_labels)
            elif defects.get('label') and not _is_benign_ai_label(defects.get('label')):
                hazard_name = _normalize_ai_label(defects.get('label'))
            else:
                hazard_name = 'No Defect Detected'

            has_ppe_hazard = any(
                'helmet' in l.lower() or 'ppe' in l.lower()
                for l in normalized_labels
            )
            boxes = _extract_bounding_boxes(
                defects,
                fallback_label=normalized_labels[0] if normalized_labels else hazard_name,
                include_ppe=has_ppe_hazard,
            )
            is_flagged = bool(normalized_labels) or res.is_blurred or bool(res.duplicate_of_photo_id) or (res.proposed_grade == 'NOT_SATISFACTORY')

            raw_sev = str(defects.get('severity') or '').strip().title()
            if raw_sev in ('Critical', 'High', 'Low'):
                severity = raw_sev
            elif (
                res.proposed_grade == 'NOT_SATISFACTORY'
                or any(l in ('Crack', 'Spallation', 'Stage Mismatch Flag', 'Duplicate Photo Alert', 'Non-Construction Photo') for l in normalized_labels)
            ):
                severity = 'Critical'
            elif any(l in ('Blurry Site Photo', 'Dark / Covered Lens Photo') for l in normalized_labels) or is_flagged:
                severity = 'High'
            else:
                severity = 'Low'

            raw_status = str(defects.get('resolution_status') or '').strip()
            hazard_status = raw_status if raw_status in ('Pending Review', 'Resolved') else ('Pending Review' if is_flagged else 'Resolved')

            first_box = [boxes[0]['x'], boxes[0]['y'], boxes[0]['w'], boxes[0]['h']] if boxes else None
            hazards.append({
                'id': f'AI-{res.id}',
                'pk': res.id,
                'houseId': proj.case_id,
                'projectId': proj.id,
                'hazardName': hazard_name,
                'labels': normalized_labels,
                'confidencePct': round(float(res.confidence_score or 0), 1),
                'severity': severity,
                'status': hazard_status,
                'engineerAssigned': proj.assigned_engineer_name or 'Unassigned',
                'detectedAt': format_local_dt(res.processed_at, '%Y-%m-%d %I:%M %p'),
                'photoUrl': build_mobile_media_url(res.photo.image_ref, request=request),
                'boundingBox': first_box,
                'boundingBoxes': boxes,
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
        sync_supabase_ai_hazard_resolution(res, resolved_by=request.user)
        return success_response(data={'id': f'AI-{res.id}', 'status': 'Resolved'}, message='AI hazard marked resolved.')
