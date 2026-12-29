from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated

from apps.accounts.account_linking import (
    sync_supabase_compliance_status,
    sync_supabase_mobile_project_delete,
    sync_supabase_visit_schedule,
)
from apps.accounts.mobile_ingest import (
    fetch_mobile_project_details_bundle,
    maybe_sync_mobile_ingest,
    review_mobile_project_document,
)
from apps.common.enums import AuditAction, UserRole
from apps.common.pagination import StandardResultsSetPagination
from apps.common.permissions import (
    CanCompleteMilestone,
    CanEditProject,
    CanViewProject,
    IsAdmin,
)
from apps.common.responses import error_response, success_response
from apps.common.utils import log_audit
from apps.projects.filters import ProjectFilter
from apps.projects.models import Photo, Project, ProjectMilestone, Visit
from apps.projects.serializers import (
    CreateProjectSerializer,
    MilestoneSerializer,
    PhotoSerializer,
    ProjectDetailSerializer,
    ProjectListSerializer,
    UpdateProjectSerializer,
    VisitSerializer,
)
from apps.projects.services import ProjectService


class ProjectViewSet(viewsets.ModelViewSet):
    """ViewSet for managing projects, milestones, visits, photos, and compliance status."""

    queryset = Project.objects.all().order_by('-created_at')
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend]
    filterset_class = ProjectFilter

    def get_permissions(self):
        if self.action == 'photos':
            if self.request.method == 'POST':
                return [IsAuthenticated(), CanEditProject()]
            return [IsAuthenticated(), CanViewProject()]
        if self.action in ['list', 'retrieve', 'milestones', 'visits', 'download_template', 'mobile_details']:
            return [IsAuthenticated(), CanViewProject()]
        elif self.action in ['create', 'update', 'partial_update', 'create_visit', 'upload_photos', 'preview_import', 'bulk_import']:
            return [IsAuthenticated(), CanEditProject()]
        elif self.action == 'destroy':
            return [IsAuthenticated(), IsAdmin()]
        elif self.action == 'complete_milestone':
            return [IsAuthenticated(), CanCompleteMilestone()]
        elif self.action in ['compliance', 'review_mobile_document']:
            return [IsAuthenticated(), IsAdmin()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action == 'list':
            return ProjectListSerializer
        elif self.action == 'create':
            return CreateProjectSerializer
        elif self.action in ['update', 'partial_update']:
            return UpdateProjectSerializer
        return ProjectDetailSerializer

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return Project.objects.none()

        qs = (
            Project.objects.select_related('assigned_engineer', 'assigned_junior_engineer')
            .prefetch_related('photos', 'milestones', 'visits')
            .all()
            .order_by('-created_at')
        )

        if user.role in (UserRole.ADMIN, UserRole.BACKEND_REVIEW_ENGINEER) or user.is_superuser:
            return qs
        elif user.role == UserRole.FIELD_ENGINEER:
            return qs.filter(assigned_engineer=user)
        elif user.role == UserRole.HOUSE_OWNER:
            filters = Q()
            if user.cnic_hash:
                filters |= Q(owner_cnic_hash=user.cnic_hash)
            if user.phone:
                filters |= Q(owner_phone=user.phone)
            if filters:
                return qs.filter(filters)
            return qs.none()

        return qs.none()

    @swagger_auto_schema(
        operation_summary='List all projects',
        operation_description='Retrieve a paginated list of projects filtered by user role and query parameters.',
        tags=['Projects'],
    )
    def list(self, request, *args, **kwargs):
        maybe_sync_mobile_ingest()
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = ProjectListSerializer(page, many=True, context={'request': request})
            return self.get_paginated_response(serializer.data)

        serializer = ProjectListSerializer(queryset, many=True, context={'request': request})
        return success_response(data=serializer.data)

    @swagger_auto_schema(
        operation_summary='Retrieve project details',
        operation_description='Retrieve full 360° detail view for a specific project.',
        tags=['Projects'],
    )
    def retrieve(self, request, *args, **kwargs):
        maybe_sync_mobile_ingest()
        instance = self.get_object()
        serializer = ProjectDetailSerializer(instance, context={'request': request})
        return success_response(data=serializer.data)

    @swagger_auto_schema(
        operation_summary='Create project',
        operation_description='Create a new project (Field Engineers / Admin). Auto-creates 15 milestones.',
        request_body=CreateProjectSerializer,
        tags=['Projects'],
    )
    def create(self, request, *args, **kwargs):
        data = request.data.copy()
        if request.user.role == UserRole.FIELD_ENGINEER and 'assigned_engineer' not in data:
            data['assigned_engineer'] = request.user.id

        serializer = CreateProjectSerializer(data=data, context={'request': request})
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Project creation failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        project = serializer.save()

        log_audit(
            user=request.user,
            action=AuditAction.CREATE,
            entity_type='project',
            entity_id=project.id,
            after={'case_id': project.case_id, 'owner_name': project.owner_name, 'district': project.district},
            request=request,
        )
        from apps.common.views import create_portal_notification
        from apps.common.enums import NotificationPriority, NotificationType
        create_portal_notification(
            notif_type=NotificationType.INSPECTION_SCHEDULED,
            title=f'New House Registered: {project.case_id}',
            body=f'{project.owner_name} ({project.district}, {project.division}) registered under ACAG.',
            project=project,
            priority=NotificationPriority.MEDIUM,
        )

        return success_response(
            data=ProjectDetailSerializer(project).data,
            message='Project created successfully.',
            status_code=status.HTTP_201_CREATED,
        )

    @swagger_auto_schema(
        operation_summary='Update project',
        operation_description='Update project details (Admin or assigned Field Engineer).',
        request_body=UpdateProjectSerializer,
        tags=['Projects'],
    )
    def update(self, request, *args, **kwargs):
        return self._update_project(request, partial=False)

    @swagger_auto_schema(
        operation_summary='Partial update project',
        operation_description='Partially update project details (Admin or assigned Field Engineer).',
        request_body=UpdateProjectSerializer,
        tags=['Projects'],
    )
    def partial_update(self, request, *args, **kwargs):
        return self._update_project(request, partial=True)

    def _update_project(self, request, partial):
        project = self.get_object()
        before = ProjectDetailSerializer(project).data

        serializer = UpdateProjectSerializer(
            project, data=request.data, partial=partial, context={'request': request}
        )
        if not serializer.is_valid():
            return error_response(
                code='VALIDATION_ERROR',
                message='Project update failed.',
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        old_status = project.status
        old_eng = project.assigned_junior_engineer_id
        project = serializer.save()
        if project.assigned_junior_engineer and not request.data.get('assigned_engineer_name'):
            project.assigned_engineer_name = project.assigned_junior_engineer.name
            project.save(update_fields=['assigned_engineer_name'])

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='project',
            entity_id=project.id,
            before={'status': old_status, 'assigned_junior_engineer': old_eng},
            after={'case_id': project.case_id, 'status': project.status, 'assigned_engineer_name': project.assigned_engineer_name},
            request=request,
        )
        from apps.common.views import create_portal_notification
        from apps.common.enums import NotificationPriority, NotificationType
        if old_status != project.status:
            create_portal_notification(
                notif_type=NotificationType.RECTIFICATION_ISSUED if project.status in ('Rejected', 'Re-Visit') else NotificationType.INSPECTION_SCHEDULED,
                title=f'House Status Updated: {project.case_id}',
                body=f'{project.owner_name} status changed from {old_status} to {project.status}.',
                project=project,
                priority=NotificationPriority.HIGH if project.status in ('Rejected', 'Re-Visit') else NotificationPriority.MEDIUM,
            )
        elif old_eng != project.assigned_junior_engineer_id and project.assigned_engineer_name:
            create_portal_notification(
                notif_type=NotificationType.INSPECTION_SCHEDULED,
                title=f'Engineer Assigned: {project.case_id}',
                body=f'{project.assigned_engineer_name} assigned to inspect {project.owner_name} ({project.district}).',
                project=project,
                priority=NotificationPriority.LOW,
            )

        return success_response(
            data=ProjectDetailSerializer(project).data,
            message='Project updated successfully.',
        )

    @swagger_auto_schema(
        operation_summary='Delete project',
        operation_description='Delete a project (Admin only).',
        tags=['Projects'],
    )
    def destroy(self, request, *args, **kwargs):
        project = self.get_object()
        before = ProjectDetailSerializer(project).data
        project_id = project.id
        case_id = project.case_id

        project.delete()
        sync_supabase_mobile_project_delete(case_id)

        log_audit(
            user=request.user,
            action=AuditAction.DELETE,
            entity_type='project',
            entity_id=project_id,
            before=before,
            request=request,
        )

        return success_response(message='Project deleted successfully.')

    @swagger_auto_schema(
        method='get',
        operation_summary='Get project milestones',
        operation_description='Get list of all 15 milestones for a project.',
        tags=['Milestones'],
    )
    @action(detail=True, methods=['get'])
    def milestones(self, request, pk=None):
        project = self.get_object()
        milestones = project.milestones.all().order_by('milestone_no')
        serializer = MilestoneSerializer(milestones, many=True)
        return success_response(data=serializer.data)

    @swagger_auto_schema(
        method='get',
        operation_summary='Get project visits',
        operation_description='Get list of all visits for a project.',
        tags=['Visits'],
    )
    @action(detail=True, methods=['get'])
    def visits(self, request, pk=None):
        project = self.get_object()
        visits = project.visits.all().order_by('created_at')
        serializer = VisitSerializer(visits, many=True)
        return success_response(data=serializer.data)

    @swagger_auto_schema(
        method='get',
        operation_summary='Get project photos',
        operation_description='Get photos for a project, optionally filtered by milestone_no.',
        manual_parameters=[
            openapi.Parameter('milestone_no', openapi.IN_QUERY, description='Filter by milestone number', type=openapi.TYPE_INTEGER)
        ],
        tags=['Photos'],
    )
    @swagger_auto_schema(
        method='post',
        operation_summary='Upload photos',
        operation_description='Upload photo records for a project milestone.',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['milestone_no', 'photos'],
            properties={
                'milestone_no': openapi.Schema(type=openapi.TYPE_INTEGER),
                'photos': openapi.Schema(type=openapi.TYPE_ARRAY, items=openapi.Schema(type=openapi.TYPE_STRING)),
                'latitude': openapi.Schema(type=openapi.TYPE_NUMBER),
                'longitude': openapi.Schema(type=openapi.TYPE_NUMBER),
                'gps_accuracy_m': openapi.Schema(type=openapi.TYPE_NUMBER),
            },
        ),
        tags=['Photos'],
    )
    @action(detail=True, methods=['get', 'post'])
    def photos(self, request, pk=None):
        if request.method == 'POST':
            return self.upload_photos(request, pk=pk)
        project = self.get_object()
        photos_qs = project.photos.all()
        milestone_no = request.query_params.get('milestone_no')
        if milestone_no:
            photos_qs = photos_qs.filter(milestone_no=milestone_no)

        serializer = PhotoSerializer(photos_qs, many=True, context={'request': request})
        return success_response(data=serializer.data)

    @swagger_auto_schema(
        method='post',
        operation_summary='Complete milestone',
        operation_description='Complete a milestone. Requires at least 1 photo reference in request body.',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['photos'],
            properties={
                'remarks': openapi.Schema(type=openapi.TYPE_STRING, description='Remarks'),
                'photos': openapi.Schema(type=openapi.TYPE_ARRAY, items=openapi.Schema(type=openapi.TYPE_STRING), description='List of image references'),
                'latitude': openapi.Schema(type=openapi.TYPE_NUMBER, description='Latitude'),
                'longitude': openapi.Schema(type=openapi.TYPE_NUMBER, description='Longitude'),
                'gps_accuracy_m': openapi.Schema(type=openapi.TYPE_NUMBER, description='GPS Accuracy in meters'),
            },
        ),
        tags=['Milestones'],
    )
    @action(detail=True, methods=['post'], url_path=r'milestones/(?P<no>\d+)/complete')
    def complete_milestone(self, request, pk=None, no=None):
        project = self.get_object()
        milestone_no = int(no)

        photos = request.data.get('photos', [])
        if not photos or not isinstance(photos, list) or len(photos) == 0:
            return error_response(
                code='PHOTO_REQUIRED',
                message='At least 1 photo is required for milestone completion.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        remarks = request.data.get('remarks', '')
        latitude = request.data.get('latitude', project.latitude)
        longitude = request.data.get('longitude', project.longitude)
        gps_accuracy_m = request.data.get('gps_accuracy_m', 5.0)

        try:
            milestone = ProjectService.complete_milestone(
                project=project,
                milestone_no=milestone_no,
                user=request.user,
                remarks=remarks,
            )
        except Exception as e:
            if hasattr(e, 'detail') and isinstance(e.detail, dict):
                code = e.detail.get('code', 'VALIDATION_ERROR')
                msg = e.detail.get('message', e.detail.get('detail', str(e)))
                return error_response(code=code, message=str(msg), status_code=status.HTTP_400_BAD_REQUEST)
            return error_response(code='MILESTONE_ERROR', message=str(e), status_code=status.HTTP_400_BAD_REQUEST)

        # Save photos
        now = timezone.now()
        created_photos = []
        for img_ref in photos:
            photo = Photo.objects.create(
                project=project,
                milestone_no=milestone_no,
                image_ref=img_ref,
                latitude=latitude,
                longitude=longitude,
                gps_accuracy_m=gps_accuracy_m,
                captured_at=now,
                uploaded_by=request.user,
            )
            created_photos.append(photo)

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='milestone',
            entity_id=milestone.id,
            after={
                'milestone_no': milestone_no,
                'status': milestone.status,
                'overall_progress_pct': project.overall_progress_pct,
            },
            request=request,
        )

        return success_response(
            data={
                'milestone': MilestoneSerializer(milestone).data,
                'overall_progress_pct': project.overall_progress_pct,
                'photos': PhotoSerializer(created_photos, many=True).data,
            },
            message=f'Milestone {milestone_no} completed successfully.',
        )

    @swagger_auto_schema(
        method='post',
        operation_summary='Create visit',
        operation_description='Create a new inspection visit record (sequential order enforced: 1 -> 2 -> 3).',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['visit_no', 'visit_date', 'latitude', 'longitude', 'progress_pct_reported'],
            properties={
                'visit_no': openapi.Schema(type=openapi.TYPE_STRING, description='Visit number (1, 2, or 3)'),
                'visit_date': openapi.Schema(type=openapi.TYPE_STRING, format=openapi.FORMAT_DATETIME),
                'latitude': openapi.Schema(type=openapi.TYPE_NUMBER),
                'longitude': openapi.Schema(type=openapi.TYPE_NUMBER),
                'progress_pct_reported': openapi.Schema(type=openapi.TYPE_NUMBER),
                'engineer_remarks': openapi.Schema(type=openapi.TYPE_STRING),
            },
        ),
        tags=['Visits'],
    )
    @action(detail=True, methods=['post'], url_path='visits')
    def create_visit(self, request, pk=None):
        project = self.get_object()
        visit_no = request.data.get('visit_no')

        try:
            visit = ProjectService.create_visit(
                project=project,
                engineer=request.user,
                visit_no=visit_no,
                data=request.data,
            )
        except Exception as e:
            if hasattr(e, 'detail') and isinstance(e.detail, dict):
                code = e.detail.get('code', 'VALIDATION_ERROR')
                msg = e.detail.get('message', e.detail.get('detail', str(e)))
                return error_response(code=code, message=str(msg), status_code=status.HTTP_400_BAD_REQUEST)
            return error_response(code='VISIT_ERROR', message=str(e), status_code=status.HTTP_400_BAD_REQUEST)

        log_audit(
            user=request.user,
            action=AuditAction.CREATE,
            entity_type='visit',
            entity_id=visit.id,
            after=VisitSerializer(visit).data,
            request=request,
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
            message='Visit created successfully.',
            status_code=status.HTTP_201_CREATED,
        )

    def upload_photos(self, request, pk=None):
        project = self.get_object()
        milestone_no = request.data.get('milestone_no')
        photos = request.data.get('photos', [])
        latitude = request.data.get('latitude', project.latitude)
        longitude = request.data.get('longitude', project.longitude)
        gps_accuracy_m = request.data.get('gps_accuracy_m', 5.0)

        if not milestone_no or not photos or not isinstance(photos, list):
            return error_response(
                code='VALIDATION_ERROR',
                message='milestone_no and a list of photos are required.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if len(photos) > 20:
            return error_response(
                code='VALIDATION_ERROR',
                message='Maximum 20 photos allowed per upload batch.',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        import base64
        import binascii
        import io
        from PIL import Image

        validated_refs = []
        for raw_ref in photos:
            if not isinstance(raw_ref, str) or not raw_ref.strip():
                return error_response(
                    code='INVALID_UPLOAD',
                    message='Each photo entry must be a valid image URL, reference, or data URI.',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            ref = raw_ref.strip()
            low = ref.lower()
            if '..' in ref or 'javascript:' in low or 'vbscript:' in low or '<script' in low:
                return error_response(
                    code='UNSAFE_UPLOAD_REJECTED',
                    message='Unsafe photo path or script payload rejected.',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if low.startswith('data:'):
                if not low.startswith(('data:image/png;base64,', 'data:image/jpeg;base64,', 'data:image/jpg;base64,', 'data:image/webp;base64,')):
                    return error_response(
                        code='INVALID_IMAGE_MIME',
                        message='Only PNG, JPEG, or WebP base64 images are allowed.',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                try:
                    b64_part = ref.split(',', 1)[1]
                    decoded = base64.b64decode(b64_part, validate=True)
                    if len(decoded) > 5 * 1024 * 1024:
                        return error_response(
                            code='FILE_TOO_LARGE',
                            message='Uploaded image exceeds 5 MB limit.',
                            status_code=status.HTTP_400_BAD_REQUEST,
                        )
                    img = Image.open(io.BytesIO(decoded))
                    img.verify()
                except (IndexError, binascii.Error, Exception):
                    return error_response(
                        code='INVALID_IMAGE_DATA',
                        message='Uploaded image data is corrupted or not a valid image file.',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
            elif len(ref) > 2048:
                return error_response(
                    code='INVALID_UPLOAD',
                    message='Photo reference URL exceeds maximum length.',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            validated_refs.append(ref)

        now = timezone.now()
        created_photos = []
        for img_ref in validated_refs:
            photo = Photo.objects.create(
                project=project,
                milestone_no=milestone_no,
                image_ref=img_ref,
                latitude=latitude,
                longitude=longitude,
                gps_accuracy_m=gps_accuracy_m,
                captured_at=now,
                uploaded_by=request.user,
            )
            created_photos.append(photo)

        return success_response(
            data=PhotoSerializer(created_photos, many=True).data,
            message='Photos uploaded successfully.',
            status_code=status.HTTP_201_CREATED,
        )

    @swagger_auto_schema(
        method='patch',
        operation_summary='Update project compliance',
        operation_description='Update compliance statuses (plans_status, environment_status, quality_status). Admin only.',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            properties={
                'plans_status': openapi.Schema(type=openapi.TYPE_STRING),
                'environment_status': openapi.Schema(type=openapi.TYPE_STRING),
                'quality_status': openapi.Schema(type=openapi.TYPE_STRING),
            },
        ),
        tags=['Projects'],
    )
    @action(detail=True, methods=['patch'], url_path='compliance')
    def compliance(self, request, pk=None):
        project = self.get_object()
        before_compliance = {
            'plans_status': project.plans_status,
            'environment_status': project.environment_status,
            'quality_status': project.quality_status,
        }

        plans_status = request.data.get('plans_status')
        environment_status = request.data.get('environment_status')
        quality_status = request.data.get('quality_status')

        updated_keys = []
        if plans_status:
            project.plans_status = plans_status
            updated_keys.append('plans_status')
        if environment_status:
            project.environment_status = environment_status
            updated_keys.append('environment_status')
        if quality_status:
            project.quality_status = quality_status
            updated_keys.append('quality_status')

        if updated_keys:
            project.save()
            sync_supabase_compliance_status(project, updated_keys)
            log_audit(
                user=request.user,
                action=AuditAction.UPDATE,
                entity_type='project_compliance',
                entity_id=project.id,
                before=before_compliance,
                after={
                    'plans_status': project.plans_status,
                    'environment_status': project.environment_status,
                    'quality_status': project.quality_status,
                },
                request=request,
            )

        return success_response(
            data={
                'plans_status': project.plans_status,
                'environment_status': project.environment_status,
                'quality_status': project.quality_status,
            },
            message='Compliance status updated successfully.',
        )

    @swagger_auto_schema(
        method='get',
        operation_summary='Download House Import Excel / CSV Template',
        operation_description='Download a pre-formatted template with standard headers and sample data for bulk house upload.',
        tags=['Projects'],
    )
    @action(detail=False, methods=['get'], url_path='download_template')
    def download_template(self, request):
        import csv
        from django.http import HttpResponse
        from apps.projects.import_utils import TEMPLATE_COLUMNS, TEMPLATE_SAMPLE_ROWS

        response = HttpResponse(content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = 'attachment; filename="ACAG_House_Import_Template.csv"'

        writer = csv.writer(response)
        writer.writerow(TEMPLATE_COLUMNS)
        for sample_row in TEMPLATE_SAMPLE_ROWS:
            writer.writerow(sample_row)
        return response

    @action(detail=False, methods=['post'], url_path='preview_import', parser_classes=[MultiPartParser, FormParser, JSONParser])
    def preview_import(self, request):
        from apps.projects.import_utils import (
            TEMPLATE_COLUMNS,
            parse_and_validate_house_rows,
            read_uploaded_rows,
        )

        uploaded_file = request.FILES.get('file')
        json_houses = request.data.get('houses')
        if json_houses is None and isinstance(request.data, list):
            json_houses = request.data

        try:
            sanitized_rows, ignored_columns = read_uploaded_rows(
                uploaded_file=uploaded_file,
                json_rows=json_houses,
            )
        except Exception as e:
            return error_response(message=f'Failed to parse file: {str(e)}', status_code=status.HTTP_400_BAD_REQUEST)

        parsed = parse_and_validate_house_rows(sanitized_rows)
        preview_rows = [
            {
                'rowIndex': r['row_index'],
                'houseIdType': r['house_id_type'] or r['project_type'],
                'ownerInfo': r['owner_info'] or r['owner_name'],
                'location': r['location'],
                'assignedEngineer': r['assigned_engineer_name'],
                'milestoneProgress': r['milestone_progress'],
                'compliancePEQ': r['compliance_peq'],
                'status': r['status'],
                'actions': r['actions'],
                'isValid': r['is_valid'],
                'isDuplicate': r['is_duplicate'],
                'duplicateReason': r['duplicate_reason'],
                'errors': r['errors'],
            }
            for r in parsed
        ]
        return success_response(
            data={
                'allowed_columns': TEMPLATE_COLUMNS,
                'ignored_columns': ignored_columns,
                'nullified_columns': ignored_columns,
                'total_rows': len(preview_rows),
                'valid_count': sum(1 for r in preview_rows if r['isValid']),
                'rows': preview_rows,
            }
        )

    @swagger_auto_schema(
        method='post',
        operation_summary='Bulk Import Houses from Excel / CSV or JSON',
        operation_description='Import using the 8 allowed columns (House ID & Type, Owner Info, Location, Assigned Engineer, Milestone Progress, Compliance (P/E/Q), Status, Actions). Extra columns are nullified.',
        tags=['Projects'],
    )
    @action(detail=False, methods=['post'], url_path='bulk_import', parser_classes=[MultiPartParser, FormParser, JSONParser])
    def bulk_import(self, request):
        from decimal import Decimal
        from django.db import transaction
        from apps.common.enums import MilestoneStatus
        from apps.projects.import_utils import (
            TEMPLATE_COLUMNS,
            parse_and_validate_house_rows,
            read_uploaded_rows,
        )
        from apps.projects.models import generate_unique_house_id

        uploaded_file = request.FILES.get('file')
        json_houses = request.data.get('houses')
        if json_houses is None and isinstance(request.data, list):
            json_houses = request.data

        try:
            sanitized_rows, ignored_columns = read_uploaded_rows(
                uploaded_file=uploaded_file,
                json_rows=json_houses,
            )
        except Exception as e:
            return error_response(message=f'Failed to parse import file: {str(e)}', status_code=status.HTTP_400_BAD_REQUEST)

        if not sanitized_rows:
            return error_response(message='The uploaded file or dataset contains no house records.', status_code=status.HTTP_400_BAD_REQUEST)

        parsed_rows = parse_and_validate_house_rows(sanitized_rows)
        total_rows = len(parsed_rows)
        created_projects = []
        failed_records = []
        duplicate_records = []
        existing_case_ids = set(Project.objects.values_list('case_id', flat=True))

        milestone_names = [
            (1, 'Site Preparation / Layout Marking'),
            (2, 'Excavation Completed'),
            (3, 'Foundation Completed'),
            (4, 'Foundation Backfilling Completed'),
            (5, 'Damp Proof Course (DPC) Completed'),
            (6, 'Plinth Filling & Compaction Completed'),
            (7, 'Wall Masonry up to Lintel Level Completed'),
            (8, 'Lintel Completed'),
            (9, 'Roof Slab (RCC) Cast Completed'),
            (10, 'Plastering Completed'),
            (11, 'Flooring Completed'),
            (12, 'Doors & Windows Installed'),
            (13, 'Electrical & Plumbing Completed'),
            (14, 'Paint & Finishing Completed'),
            (15, 'House Construction Completed'),
        ]

        for r in parsed_rows:
            if r['is_duplicate']:
                duplicate_records.append({
                    'row_index': r['row_index'],
                    'owner_name': r['owner_name'] or '(None)',
                    'cnic': r['owner_cnic'] or '(None)',
                    'existing_house_id': r['existing_ref'],
                    'reason': r['duplicate_reason'],
                })
                continue

            if not r['is_valid']:
                failed_records.append({
                    'row_index': r['row_index'],
                    'owner_name': r['owner_name'] or '(Missing)',
                    'cnic': r['owner_cnic'] or '(Missing)',
                    'reason': '; '.join(r['errors']),
                })
                continue

            case_id = r['case_id'] if (r['case_id'] and r['case_id'] not in existing_case_ids) else generate_unique_house_id()
            is_pre_completed = r['project_type'] == 'COMPLETED'
            progress_pct = 100.0 if is_pre_completed else 0.0
            current_stage = 'House Construction Completed' if is_pre_completed else 'Site Preparation'

            try:
                with transaction.atomic():
                    project = Project.objects.create(
                        case_id=case_id,
                        owner_name=r['owner_name'],
                        owner_cnic=r['owner_cnic'],
                        owner_phone=r['owner_phone'],
                        owner_email='',
                        division=r['division'],
                        district=r['district'],
                        tehsil=r['tehsil'],
                        union_council='',
                        address=r['address'],
                        latitude=r['lat'],
                        longitude=r['lng'],
                        project_type=r['project_type'],
                        plot_size_marla=5.0,
                        covered_area_sqft=800.0,
                        floors=1,
                        loan_approved=Decimal('0.00'),
                        loan_disbursed=Decimal('0.00'),
                        loan_status='Not Applicable',
                        status=r['status'],
                        current_stage=current_stage,
                        overall_progress_pct=progress_pct,
                        safety_status='Safe',
                        plans_status=r['plans_status'],
                        environment_status=r['environment_status'],
                        quality_status=r['quality_status'],
                        remarks='',
                        assigned_engineer=r['matched_user'],
                        assigned_junior_engineer=r['matched_junior'],
                        assigned_engineer_name=r['assigned_engineer_name'],
                    )

                    for m_no, _title in milestone_names:
                        ProjectMilestone.objects.create(
                            project=project,
                            milestone_no=m_no,
                            status=MilestoneStatus.COMPLETED if is_pre_completed else MilestoneStatus.PENDING,
                            completed_date=timezone.now() if is_pre_completed else None,
                            remarks='Registered as completed home' if is_pre_completed else '',
                        )

                    project.current_milestone_no = 15 if is_pre_completed else 1
                    project.save(update_fields=['current_milestone_no'])
                    ProjectService.calculate_progress(project)
                    existing_case_ids.add(case_id)
                    created_projects.append(project)
            except Exception as e:
                failed_records.append({
                    'row_index': r['row_index'],
                    'owner_name': r['owner_name'],
                    'cnic': r['owner_cnic'],
                    'reason': f'Database error: {str(e)}',
                })

        if created_projects:
            log_audit(
                user=request.user,
                action=AuditAction.CREATE,
                entity_type='bulk_house_import',
                entity_id=created_projects[0].id,
                after={'imported_count': len(created_projects), 'total_rows': total_rows, 'ignored_columns': ignored_columns},
                request=request,
            )

        serialized_houses = ProjectListSerializer(created_projects, many=True).data

        summary = {
            'total_rows': total_rows,
            'successful_count': len(created_projects),
            'failed_count': len(failed_records),
            'duplicate_count': len(duplicate_records),
            'allowed_columns': TEMPLATE_COLUMNS,
            'ignored_columns': ignored_columns,
            'nullified_columns': ignored_columns,
            'imported_houses': serialized_houses,
            'failed_records': failed_records,
            'duplicate_records': duplicate_records,
        }

        return success_response(
            data=summary,
            message=f'Bulk import completed: {len(created_projects)} imported, {len(duplicate_records)} duplicate(s), {len(failed_records)} failed.',
            status_code=status.HTTP_201_CREATED if created_projects else status.HTTP_200_OK,
        )

    @action(detail=True, methods=['get'], url_path='mobile-details')
    def mobile_details(self, request, pk=None):
        project = self.get_object()
        bundle = fetch_mobile_project_details_bundle(project, request=request)
        return success_response(data=bundle)

    @action(
        detail=True,
        methods=['post'],
        url_path=r'mobile-documents/(?P<doc_id>[^/.]+)/review',
    )
    def review_mobile_document(self, request, pk=None, doc_id=None):
        project = self.get_object()
        decision = request.data.get('decision') or request.data.get('status') or ''
        notes = request.data.get('notes') or ''
        try:
            updated = review_mobile_project_document(project, doc_id, decision, notes=notes)
        except ValueError as exc:
            return error_response(code='VALIDATION_ERROR', message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        except RuntimeError as exc:
            return error_response(code='SUPABASE_UNCONFIGURED', message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        if updated is None:
            return error_response(code='NOT_FOUND', message='Mobile document not found.', status_code=status.HTTP_404_NOT_FOUND)

        log_audit(
            user=request.user,
            action=AuditAction.UPDATE,
            entity_type='mobile_document_review',
            entity_id=project.id,
            after={'doc_id': doc_id, 'decision': str(decision).lower(), 'notes': notes},
            request=request,
        )
        return success_response(
            data=updated,
            message=f'Document marked {str(decision).lower()}.',
        )

