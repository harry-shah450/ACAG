from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.account_linking import sync_supabase_visit_schedule
from apps.accounts.mobile_ingest import (
    fetch_mobile_complaint_media_bytes,
    fetch_mobile_document_media_bytes,
    fetch_mobile_project_image_bytes,
    fetch_mobile_stage_media_bytes,
    maybe_sync_mobile_ingest,
    sync_mobile_supabase_ingest,
)
from apps.common.enums import AuditAction, NotificationPriority, NotificationType, UserRole
from apps.common.responses import error_response, success_response
from apps.common.utils import log_audit
from apps.common.views import create_portal_notification
from apps.projects.models import Project, Visit
from apps.projects.serializers import VisitSerializer
from apps.projects.services import ProjectService


def _can_manage_visits(user):
    if not user or not user.is_authenticated:
        return False
    return user.role in (UserRole.ADMIN, UserRole.FIELD_ENGINEER) or user.is_superuser


class GlobalVisitListCreateView(APIView):
    """List all field engineer visits or schedule/record a new visit."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        maybe_sync_mobile_ingest()
        user = request.user
        qs = Visit.objects.select_related(
            'project', 'engineer', 'assigned_junior_engineer'
        ).order_by('-visit_date', '-created_at')

        if user.role == UserRole.FIELD_ENGINEER:
            qs = qs.filter(Q(engineer=user) | Q(project__assigned_engineer=user))
        elif user.role == UserRole.HOUSE_OWNER:
            qs = qs.filter(
                Q(project__owner_cnic_hash=user.cnic_hash)
                | Q(project__owner_phone=user.phone)
            )

        project_id = request.query_params.get('project_id')
        case_id = request.query_params.get('case_id')
        status_filter = request.query_params.get('status')

        if project_id:
            qs = qs.filter(project_id=project_id)
        if case_id:
            qs = qs.filter(project__case_id__iexact=case_id)
        if status_filter:
            qs = qs.filter(status__iexact=status_filter)

        serializer = VisitSerializer(qs, many=True)
        return success_response(data={'results': serializer.data, 'count': len(serializer.data)})

    def post(self, request):
        if not _can_manage_visits(request.user):
            return error_response(
                code='PERMISSION_DENIED',
                message='You do not have permission to schedule or record visits.',
                status_code=status.HTTP_403_FORBIDDEN,
            )

        data = request.data.copy()
        project = None
        project_id = data.get('project') or data.get('project_id')
        case_id = data.get('case_id') or data.get('house_id')

        if project_id:
            try:
                project = Project.objects.filter(pk=int(project_id)).first()
            except (ValueError, TypeError):
                project = Project.objects.filter(case_id__iexact=str(project_id)).first()
        if project is None and case_id:
            project = Project.objects.filter(case_id__iexact=str(case_id)).first()
        if project is None:
            return error_response(
                code='VALIDATION_ERROR',
                message='Valid house / project reference is required to record a visit.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        visit_date_raw = data.get('visit_date')
        if visit_date_raw and len(str(visit_date_raw)) == 10:
            visit_date_raw = f'{visit_date_raw}T10:00:00Z'

        visit_payload = {
            'visit_date': visit_date_raw or timezone.now().isoformat(),
            'visit_time': data.get('visit_time') or '10:00 AM',
            'visit_type': data.get('visit_type') or 'Routine Milestone Audit',
            'stage': data.get('stage') or project.current_stage or 'Site Preparation',
            'latitude': data.get('latitude', project.latitude),
            'longitude': data.get('longitude', project.longitude),
            'progress_pct_reported': data.get('progress_pct_reported', project.overall_progress_pct),
            'engineer_remarks': data.get('purpose') or data.get('engineer_remarks') or data.get('notes') or '',
            'status': data.get('status') or 'Scheduled',
            'assigned_junior_engineer': data.get('assigned_junior_engineer') or data.get('engineer_id'),
            'assigned_engineer_name': data.get('assigned_engineer_name') or data.get('engineer_name') or '',
            'reinspection_required': bool(data.get('reinspection_required', False)),
        }

        visit = ProjectService.create_visit(
            project=project,
            engineer=request.user,
            visit_no=data.get('visit_no'),
            data=visit_payload,
        )

        # Keep house's next/last inspection metadata in sync
        visit_date_only = visit.visit_date.date() if hasattr(visit.visit_date, 'date') else timezone.now().date()
        if visit.status == 'Completed':
            project.last_inspection_date = visit_date_only
        else:
            project.next_inspection_date = visit_date_only
        if visit.reinspection_required:
            project.status = 'Re-Visit'
            if visit.engineer_remarks:
                project.revisit_reason = visit.engineer_remarks
        project.save()

        log_audit(
            user=request.user,
            action=AuditAction.CREATE,
            entity_type='visit',
            entity_id=visit.id,
            after={'case_id': project.case_id, 'visit_type': visit.visit_type, 'status': visit.status},
            request=request,
        )
        create_portal_notification(
            notif_type=NotificationType.INSPECTION_SCHEDULED,
            title=f'Field Visit {visit.status}: {project.case_id}',
            body=f'{visit.assigned_engineer_name or "Field Engineer"} — {visit.visit_type} ({visit_date_only})',
            project=project,
            priority=NotificationPriority.HIGH if visit.reinspection_required else NotificationPriority.MEDIUM,
        )
        visit_event = (
            'revisit'
            if visit.reinspection_required
            else ('approved' if visit.status == 'Completed' else 'scheduled')
        )
        sync_supabase_visit_schedule(
            visit,
            event=visit_event,
            reason=visit.engineer_remarks,
            sync_next_date=(visit.status != 'Completed'),
        )

        return success_response(
            data=VisitSerializer(visit).data,
            message='Visit recorded successfully.',
            status_code=status.HTTP_201_CREATED,
        )


class VisitApproveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_manage_visits(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        visit = get_object_or_404(Visit, pk=id)
        visit.status = 'Completed'
        visit.admin_approved = True
        visit.reinspection_required = False
        visit.save(update_fields=['status', 'admin_approved', 'reinspection_required'])

        visit.project.last_inspection_date = timezone.now().date()
        if visit.project.status == 'Re-Visit':
            visit.project.status = 'Under Construction'
            visit.project.revisit_reason = ''
        visit.project.save()

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='visit_approval',
            entity_id=visit.id,
            after={'case_id': visit.project.case_id, 'admin_approved': True},
            request=request,
        )
        create_portal_notification(
            notif_type=NotificationType.INSPECTION_SCHEDULED,
            title=f'Visit Approved: {visit.project.case_id}',
            body=f'Inspection visit #{visit.id} verified and approved.',
            project=visit.project,
            priority=NotificationPriority.LOW,
        )
        sync_supabase_visit_schedule(visit, event='approved', sync_next_date=False)
        return success_response(data=VisitSerializer(visit).data, message='Visit report approved.')


class VisitReInspectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, id):
        if not _can_manage_visits(request.user):
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)
        visit = get_object_or_404(Visit, pk=id)
        reason = request.data.get('reason') or 'Site re-inspection requested by admin.'
        visit_date_raw = request.data.get('visit_date')
        update_fields = ['status', 'admin_approved', 'reinspection_required', 'engineer_remarks']
        if visit_date_raw:
            if len(str(visit_date_raw)) == 10:
                visit_date_raw = f'{visit_date_raw}T10:00:00Z'
            visit.visit_date = visit_date_raw
            update_fields.append('visit_date')
        visit.status = 'Scheduled'
        visit.admin_approved = False
        visit.reinspection_required = True
        visit.engineer_remarks = f'[RE-INSPECTION REQUIRED]: {reason}'
        visit.save(update_fields=update_fields)

        visit.project.status = 'Re-Visit'
        visit.project.revisit_reason = reason
        proj_fields = ['status', 'revisit_reason', 'updated_at']
        if visit_date_raw:
            from django.utils.dateparse import parse_date, parse_datetime
            parsed = parse_datetime(str(visit_date_raw)) or parse_date(str(visit_date_raw)[:10])
            if parsed is not None:
                visit.project.next_inspection_date = parsed.date() if hasattr(parsed, 'date') else parsed
                proj_fields.append('next_inspection_date')
        visit.project.save(update_fields=proj_fields)

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='visit_reinspection',
            entity_id=visit.id,
            after={'case_id': visit.project.case_id, 'reinspection_required': True, 'reason': reason},
            request=request,
        )
        create_portal_notification(
            notif_type=NotificationType.RECTIFICATION_ISSUED,
            title=f'Re-Inspection Ordered: {visit.project.case_id}',
            body=reason,
            project=visit.project,
            priority=NotificationPriority.HIGH,
        )
        today_start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
        sync_next = bool(visit_date_raw) or (
            hasattr(visit.visit_date, 'tzinfo') and visit.visit_date >= today_start
        )
        sync_supabase_visit_schedule(
            visit,
            event='revisit',
            reason=reason,
            sync_next_date=sync_next,
        )
        return success_response(data=VisitSerializer(visit).data, message='Re-inspection ordered successfully.')


class MobileIngestSyncView(APIView):
    """Manually trigger Mobile Supabase -> Dashboard ingest (Stages, Photos, AI Results, Visits)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.role not in (
            UserRole.ADMIN,
            UserRole.BACKEND_REVIEW_ENGINEER,
            UserRole.FIELD_ENGINEER,
        ) and not request.user.is_superuser:
            return error_response(code='PERMISSION_DENIED', message='Permission denied.', status_code=403)

        case_id = (
            request.data.get('case_id')
            or request.query_params.get('case_id')
            or None
        )
        stats = sync_mobile_supabase_ingest(project_case_id=case_id)
        if stats is None:
            return error_response(
                code='SUPABASE_SYNC_UNAVAILABLE',
                message='Mobile Supabase sync is not configured or temporarily unavailable.',
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return success_response(data=stats, message='Mobile data synced into dashboard.')


class MobileMediaView(APIView):
    """Serve mobile-submitted base64 photos stored in Supabase without storing blobs in Django DB."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, stage_id=None, index=0, image_id=None, complaint_id=None, doc_id=None):
        if stage_id is not None:
            raw_bytes, mime = fetch_mobile_stage_media_bytes(stage_id, index=index)
        elif image_id is not None:
            raw_bytes, mime = fetch_mobile_project_image_bytes(image_id)
        elif complaint_id is not None:
            raw_bytes, mime = fetch_mobile_complaint_media_bytes(complaint_id)
        elif doc_id is not None:
            raw_bytes, mime = fetch_mobile_document_media_bytes(doc_id, index=index)
        else:
            raw_bytes, mime = None, None

        if not raw_bytes:
            return HttpResponse(status=404)

        resp = HttpResponse(raw_bytes, content_type=mime or 'image/jpeg')
        resp['Cache-Control'] = 'public, max-age=86400'
        return resp
