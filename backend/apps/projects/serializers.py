from decimal import Decimal
from django.db import transaction
from rest_framework import serializers

from apps.accounts.account_linking import (
    compute_cnic_hash,
    create_linked_mobile_user,
    normalize_email,
    send_mobile_credentials_email,
    sync_supabase_mobile_account,
    validate_pak_phone_value,
    validate_real_email_value,
    validate_strong_password_value,
)
from apps.accounts.models import JuniorEngineer, User
from apps.common.enums import MilestoneStatus, ProjectType, UserRole
from apps.projects.models import (
    MilestoneDefinition,
    Photo,
    Project,
    ProjectMilestone,
    Visit,
)
from apps.projects.services import ProjectService


class MilestoneDefinitionSerializer(serializers.ModelSerializer):
    weight = serializers.SerializerMethodField()

    class Meta:
        model = MilestoneDefinition
        fields = ['milestone_no', 'name', 'weight', 'phase']
        read_only_fields = fields

    def get_weight(self, obj):
        weights = ProjectService.get_milestone_weights()
        return weights.get(obj.milestone_no, getattr(obj, 'duration_days', 0))


class MilestoneSerializer(serializers.ModelSerializer):
    completed_by_name = serializers.SerializerMethodField()
    phase = serializers.SerializerMethodField()
    weight = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()

    class Meta:
        model = ProjectMilestone
        fields = [
            'id',
            'milestone_no',
            'name',
            'status',
            'completed_date',
            'completed_by',
            'completed_by_name',
            'remarks',
            'phase',
            'weight',
        ]
        read_only_fields = fields

    def get_completed_by_name(self, obj):
        if obj.completed_by:
            return obj.completed_by.get_full_name() or obj.completed_by.username
        return None

    def get_phase(self, obj):
        defn = MilestoneDefinition.objects.filter(milestone_no=obj.milestone_no).first()
        if defn:
            return defn.phase
        return ProjectService.get_phase(obj.milestone_no)

    def get_weight(self, obj):
        return ProjectService.get_milestone_weights().get(obj.milestone_no, 0)

    def get_name(self, obj):
        defn = MilestoneDefinition.objects.filter(milestone_no=obj.milestone_no).first()
        return defn.name if defn else f'Milestone {obj.milestone_no}'


class VisitSerializer(serializers.ModelSerializer):
    engineer_name = serializers.SerializerMethodField()
    visit_no_display = serializers.CharField(source='visit_type', read_only=True)
    case_id = serializers.CharField(source='project.case_id', read_only=True)
    house_id = serializers.CharField(source='project.case_id', read_only=True)
    owner_name = serializers.CharField(source='project.owner_name', read_only=True)
    division = serializers.CharField(source='project.division', read_only=True)
    district = serializers.CharField(source='project.district', read_only=True)

    class Meta:
        model = Visit
        fields = [
            'id',
            'project',
            'case_id',
            'house_id',
            'owner_name',
            'division',
            'district',
            'visit_no',
            'visit_type',
            'visit_no_display',
            'stage',
            'visit_date',
            'visit_time',
            'latitude',
            'longitude',
            'progress_pct_reported',
            'engineer_remarks',
            'status',
            'admin_approved',
            'reinspection_required',
            'created_at',
            'engineer',
            'assigned_junior_engineer',
            'assigned_engineer_name',
            'engineer_name',
        ]
        read_only_fields = ['id', 'created_at', 'engineer_name', 'visit_no_display', 'case_id', 'house_id', 'owner_name', 'division', 'district']

    def get_engineer_name(self, obj):
        if obj.assigned_engineer_name:
            return obj.assigned_engineer_name
        if obj.assigned_junior_engineer:
            return obj.assigned_junior_engineer.name
        if obj.engineer:
            return obj.engineer.get_full_name() or obj.engineer.username
        return 'Unassigned'


class PhotoSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Photo
        fields = [
            'id',
            'image_ref',
            'milestone_no',
            'latitude',
            'longitude',
            'gps_accuracy_m',
            'captured_at',
            'uploaded_by',
            'uploaded_by_name',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at', 'uploaded_by_name']

    def get_uploaded_by_name(self, obj):
        if obj.uploaded_by:
            return obj.uploaded_by.get_full_name() or obj.uploaded_by.username
        return None


class ProjectListSerializer(serializers.ModelSerializer):
    assigned_engineer_name = serializers.SerializerMethodField()
    compliance = serializers.SerializerMethodField()
    remaining_loan = serializers.SerializerMethodField()
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            'id',
            'case_id',
            'owner_name',
            'owner_phone',
            'owner_cnic',
            'owner_cnic_hash',
            'owner_email',
            'division',
            'district',
            'tehsil',
            'union_council',
            'address',
            'latitude',
            'longitude',
            'project_type',
            'plot_size_marla',
            'covered_area_sqft',
            'floors',
            'loan_approved',
            'loan_disbursed',
            'remaining_loan',
            'loan_status',
            'loan_application_date',
            'status',
            'current_stage',
            'overall_progress_pct',
            'start_date',
            'expected_completion_date',
            'stage_start_date',
            'last_inspection_date',
            'next_inspection_date',
            'safety_status',
            'open_safety_issues',
            'last_safety_inspection',
            'safety_remarks',
            'remarks',
            'revisit_reason',
            'assigned_engineer',
            'assigned_junior_engineer',
            'assigned_engineer_name',
            'plans_status',
            'environment_status',
            'quality_status',
            'compliance',
            'site_risk_flag',
            'current_milestone_no',
            'photos',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'remaining_loan', 'compliance', 'photos']

    def get_assigned_engineer_name(self, obj):
        if obj.assigned_engineer_name:
            return obj.assigned_engineer_name
        if obj.assigned_junior_engineer:
            return obj.assigned_junior_engineer.name
        if obj.assigned_engineer:
            return obj.assigned_engineer.get_full_name() or obj.assigned_engineer.username
        return 'Unassigned'

    def get_remaining_loan(self, obj):
        return max(Decimal('0.00'), (obj.loan_approved or Decimal('0.00')) - (obj.loan_disbursed or Decimal('0.00')))

    def get_compliance(self, obj):
        return {
            'plans_status': obj.plans_status,
            'environment_status': obj.environment_status,
            'quality_status': obj.quality_status,
        }


class ProjectDetailSerializer(serializers.ModelSerializer):
    assigned_engineer_name = serializers.SerializerMethodField()
    compliance = serializers.SerializerMethodField()
    compliance_scores = serializers.SerializerMethodField()
    current_phase = serializers.SerializerMethodField()
    completion_percentage = serializers.SerializerMethodField()
    remaining_loan = serializers.SerializerMethodField()
    milestones = MilestoneSerializer(many=True, read_only=True)
    visits = VisitSerializer(many=True, read_only=True)
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            'id',
            'case_id',
            'owner_name',
            'owner_phone',
            'owner_cnic',
            'owner_cnic_hash',
            'owner_email',
            'division',
            'district',
            'tehsil',
            'union_council',
            'address',
            'latitude',
            'longitude',
            'project_type',
            'plot_size_marla',
            'covered_area_sqft',
            'floors',
            'loan_approved',
            'loan_disbursed',
            'remaining_loan',
            'loan_status',
            'loan_application_date',
            'status',
            'current_stage',
            'overall_progress_pct',
            'start_date',
            'expected_completion_date',
            'stage_start_date',
            'last_inspection_date',
            'next_inspection_date',
            'safety_status',
            'open_safety_issues',
            'last_safety_inspection',
            'safety_remarks',
            'remarks',
            'revisit_reason',
            'assigned_engineer',
            'assigned_junior_engineer',
            'assigned_engineer_name',
            'plans_status',
            'environment_status',
            'quality_status',
            'compliance',
            'compliance_scores',
            'site_risk_flag',
            'current_milestone_no',
            'current_phase',
            'completion_percentage',
            'milestones',
            'visits',
            'photos',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_assigned_engineer_name(self, obj):
        if obj.assigned_engineer_name:
            return obj.assigned_engineer_name
        if obj.assigned_junior_engineer:
            return obj.assigned_junior_engineer.name
        if obj.assigned_engineer:
            return obj.assigned_engineer.get_full_name() or obj.assigned_engineer.username
        return 'Unassigned'

    def get_remaining_loan(self, obj):
        return max(Decimal('0.00'), (obj.loan_approved or Decimal('0.00')) - (obj.loan_disbursed or Decimal('0.00')))

    def get_compliance(self, obj):
        return {
            'plans_status': obj.plans_status,
            'environment_status': obj.environment_status,
            'quality_status': obj.quality_status,
        }

    def get_compliance_scores(self, obj):
        from apps.compliance.services import ComplianceService
        return ComplianceService.get_project_scores(obj)

    def get_current_phase(self, obj):
        return ProjectService.get_phase(obj.current_milestone_no)

    def get_completion_percentage(self, obj):
        return obj.overall_progress_pct


class CreateProjectSerializer(serializers.ModelSerializer):
    case_id = serializers.CharField(required=False, allow_blank=True)
    owner_email = serializers.EmailField(required=True, allow_blank=False)
    password = serializers.CharField(write_only=True, required=True, allow_blank=False)
    confirm_password = serializers.CharField(write_only=True, required=False, allow_blank=False)
    latitude = serializers.FloatField(required=False, default=31.5204)
    longitude = serializers.FloatField(required=False, default=74.3587)
    overall_progress_pct = serializers.FloatField(required=False, default=0.0)
    covered_area_sqft = serializers.FloatField(required=False, default=800.0, min_value=0.0, max_value=800.0)
    floors = serializers.IntegerField(required=False, default=1, min_value=1, max_value=1)
    open_safety_issues = serializers.IntegerField(required=False, default=0, min_value=0, max_value=100)
    loan_approved = serializers.DecimalField(max_digits=12, decimal_places=2, coerce_to_string=False, required=False, default=Decimal('0.00'))
    loan_disbursed = serializers.DecimalField(max_digits=12, decimal_places=2, coerce_to_string=False, required=False, default=Decimal('0.00'))
    assigned_engineer = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=UserRole.FIELD_ENGINEER),
        required=False,
        allow_null=True,
    )
    assigned_junior_engineer = serializers.PrimaryKeyRelatedField(
        queryset=JuniorEngineer.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Project
        fields = [
            'case_id',
            'owner_name',
            'owner_phone',
            'owner_cnic',
            'owner_cnic_hash',
            'owner_email',
            'division',
            'district',
            'tehsil',
            'union_council',
            'address',
            'latitude',
            'longitude',
            'project_type',
            'plot_size_marla',
            'covered_area_sqft',
            'floors',
            'loan_approved',
            'loan_disbursed',
            'loan_status',
            'loan_application_date',
            'status',
            'current_stage',
            'overall_progress_pct',
            'start_date',
            'expected_completion_date',
            'stage_start_date',
            'last_inspection_date',
            'next_inspection_date',
            'safety_status',
            'open_safety_issues',
            'last_safety_inspection',
            'safety_remarks',
            'remarks',
            'revisit_reason',
            'assigned_engineer',
            'assigned_junior_engineer',
            'assigned_engineer_name',
            'password',
            'confirm_password',
        ]

    def to_internal_value(self, data):
        # Sanitize Swagger default dummy values
        if isinstance(data, dict):
            data = data.copy()
            if data.get('assigned_engineer') in (0, '0', '', 'string'):
                data['assigned_engineer'] = None
            if data.get('assigned_junior_engineer') in (0, '0', '', 'string'):
                data['assigned_junior_engineer'] = None
            if data.get('loan_approved') in ('string', '', None):
                data['loan_approved'] = 0.00
            if data.get('loan_disbursed') in ('string', '', None):
                data['loan_disbursed'] = 0.00
            if data.get('floors') in (9223372036854775807, '9223372036854775807', 'string', '', None):
                data['floors'] = 1
            else:
                data['floors'] = 1
            if data.get('open_safety_issues') in (9223372036854775807, '9223372036854775807', 'string', '', None):
                data['open_safety_issues'] = 0
            if data.get('latitude') == 'string':
                data['latitude'] = 31.5204
            if data.get('longitude') == 'string':
                data['longitude'] = 74.3587
            if data.get('plot_size_marla') == 'string':
                data['plot_size_marla'] = 5.0
            if data.get('covered_area_sqft') in ('string', '', None):
                data['covered_area_sqft'] = 800.0
            if data.get('overall_progress_pct') == 'string':
                data['overall_progress_pct'] = 0.0
            raw_pt = str(data.get('project_type') or '').strip().upper()
            if raw_pt in ('COMPLETED', 'COMPLETED HOME'):
                data['project_type'] = ProjectType.COMPLETED_HOME
        return super().to_internal_value(data)

    def validate_covered_area_sqft(self, value):
        if value is not None and value > 800:
            raise serializers.ValidationError('ACAG program maximum covered area is strictly 800 sq.ft.')
        return value

    def validate_latitude(self, value):
        if value is not None and (value < -90 or value > 90):
            raise serializers.ValidationError('Latitude must be between -90 and 90 degrees.')
        return value

    def validate_longitude(self, value):
        if value is not None and (value < -180 or value > 180):
            raise serializers.ValidationError('Longitude must be between -180 and 180 degrees.')
        return value

    def validate_owner_phone(self, value):
        return validate_pak_phone_value(value)

    def validate_owner_email(self, value):
        clean = validate_real_email_value(value)
        if User.objects.filter(email__iexact=clean).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return clean

    def validate(self, attrs):
        password = attrs.get('password') or ''
        confirm_password = attrs.get('confirm_password')
        validate_strong_password_value(password)
        if confirm_password is not None and confirm_password != password:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        return attrs

    def validate_overall_progress_pct(self, value):
        if value is not None and (value < 0 or value > 100):
            raise serializers.ValidationError('Progress percentage must be between 0 and 100.')
        return value

    def validate_assigned_engineer(self, value):
        if value and value.role != UserRole.FIELD_ENGINEER:
            raise serializers.ValidationError('Assigned engineer must be a field engineer.')
        return value

    def _resolve_field_engineer_user(self, assigned_junior):
        if not assigned_junior:
            return None
        if getattr(assigned_junior, 'user_id', None):
            return assigned_junior.user
        if assigned_junior.email:
            return User.objects.filter(
                email__iexact=assigned_junior.email.strip(),
                role=UserRole.FIELD_ENGINEER,
            ).first()
        return None

    def create(self, validated_data):
        from apps.projects.models import generate_unique_house_id
        from django.utils import timezone

        password = validated_data.pop('password')
        validated_data.pop('confirm_password', None)
        clean_email = normalize_email(validated_data.get('owner_email'))
        validated_data['owner_email'] = clean_email

        if not validated_data.get('case_id'):
            validated_data['case_id'] = generate_unique_house_id()

        # ACAG program strict defaults: single storey, covered area <= 800 sq.ft, 0% until verified
        validated_data['floors'] = 1
        if not validated_data.get('covered_area_sqft') or validated_data['covered_area_sqft'] > 800:
            validated_data['covered_area_sqft'] = 800.0
        if not validated_data.get('project_type'):
            validated_data['project_type'] = 'VACANT_PLOT'

        # Resolve linked field engineer user & engineer name
        assigned_junior = validated_data.get('assigned_junior_engineer')
        assigned_user = validated_data.get('assigned_engineer')
        if assigned_junior and not assigned_user:
            assigned_user = self._resolve_field_engineer_user(assigned_junior)
            if assigned_user:
                validated_data['assigned_engineer'] = assigned_user
        if assigned_junior and not validated_data.get('assigned_engineer_name'):
            validated_data['assigned_engineer_name'] = assigned_junior.name
        elif assigned_user and not validated_data.get('assigned_engineer_name'):
            validated_data['assigned_engineer_name'] = assigned_user.get_full_name() or assigned_user.username

        project_type = str(validated_data.get('project_type') or '').upper()
        is_pre_completed = project_type in ('COMPLETED', 'COMPLETED_HOME', 'COMPLETED HOME')
        validated_data['current_milestone_no'] = 15 if is_pre_completed else 1
        validated_data['overall_progress_pct'] = 100.0 if is_pre_completed else 0.0

        cnic = validated_data.get('owner_cnic', '')
        if cnic and not validated_data.get('owner_cnic_hash'):
            validated_data['owner_cnic_hash'] = compute_cnic_hash(cnic)

        with transaction.atomic():
            create_linked_mobile_user(
                role=UserRole.HOUSE_OWNER,
                email=clean_email,
                password=password,
                full_name=validated_data.get('owner_name', ''),
                phone=validated_data.get('owner_phone', ''),
                cnic=cnic,
                division=validated_data.get('division', ''),
                district=validated_data.get('district', ''),
                is_active=True,
            )

            project = Project.objects.create(**validated_data)

            # Create all 15 official ACAG milestones
            milestones = []
            for i in range(1, 16):
                milestones.append(
                    ProjectMilestone(
                        project=project,
                        milestone_no=i,
                        status=MilestoneStatus.COMPLETED if is_pre_completed else MilestoneStatus.PENDING,
                        completed_date=timezone.now() if is_pre_completed else None,
                        remarks='Registered as completed home' if is_pre_completed else '',
                    )
                )
            ProjectMilestone.objects.bulk_create(milestones)
            ProjectService.calculate_progress(project)

        assigned_eng_email = ''
        if assigned_user and assigned_user.email:
            assigned_eng_email = assigned_user.email
        elif assigned_junior and assigned_junior.email:
            assigned_eng_email = assigned_junior.email

        sync_supabase_mobile_account(
            role=UserRole.HOUSE_OWNER,
            email=clean_email,
            password=password,
            full_name=project.owner_name,
            phone=project.owner_phone,
            cnic=project.owner_cnic,
            division=project.division,
            district=project.district,
            tehsil=project.tehsil,
            address=project.address,
            project_code=project.case_id,
            latitude=project.latitude,
            longitude=project.longitude,
            project_type=project.project_type,
            assigned_engineer_email=assigned_eng_email,
        )
        send_mobile_credentials_email(
            role=UserRole.HOUSE_OWNER,
            email=clean_email,
            password=password,
            full_name=project.owner_name,
            division=project.division,
            district=project.district,
            case_id=project.case_id,
        )
        return project


class UpdateProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            'case_id',
            'owner_name',
            'owner_phone',
            'owner_cnic',
            'owner_cnic_hash',
            'owner_email',
            'division',
            'district',
            'tehsil',
            'union_council',
            'address',
            'latitude',
            'longitude',
            'project_type',
            'plot_size_marla',
            'covered_area_sqft',
            'floors',
            'loan_approved',
            'loan_disbursed',
            'loan_status',
            'loan_application_date',
            'status',
            'current_stage',
            'overall_progress_pct',
            'start_date',
            'expected_completion_date',
            'stage_start_date',
            'last_inspection_date',
            'next_inspection_date',
            'safety_status',
            'open_safety_issues',
            'last_safety_inspection',
            'safety_remarks',
            'remarks',
            'revisit_reason',
            'assigned_engineer',
            'assigned_junior_engineer',
            'assigned_engineer_name',
            'plans_status',
            'environment_status',
            'quality_status',
            'site_risk_flag',
        ]

    def validate_latitude(self, value):
        if value is not None and (value < -90 or value > 90):
            raise serializers.ValidationError('Latitude must be between -90 and 90 degrees.')
        return value

    def validate_longitude(self, value):
        if value is not None and (value < -180 or value > 180):
            raise serializers.ValidationError('Longitude must be between -180 and 180 degrees.')
        return value

    def validate_owner_phone(self, value):
        import re
        clean = (value or '').strip()
        if clean and not re.fullmatch(r'\+92\d{10}', clean):
            raise serializers.ValidationError(
                'Phone number must start with +92 followed by exactly 10 digits (e.g. +923001234567).'
            )
        return clean

    def validate_assigned_engineer(self, value):
        if value and value.role != UserRole.FIELD_ENGINEER:
            raise serializers.ValidationError('Assigned engineer must be a field engineer.')
        return value

    def update(self, instance, validated_data):
        if 'assigned_junior_engineer' in validated_data and 'assigned_engineer' not in validated_data:
            junior = validated_data.get('assigned_junior_engineer')
            if junior is None:
                validated_data['assigned_engineer'] = None
            elif getattr(junior, 'user_id', None):
                validated_data['assigned_engineer'] = junior.user
            elif junior.email:
                matched = User.objects.filter(
                    email__iexact=junior.email.strip(),
                    role=UserRole.FIELD_ENGINEER,
                ).first()
                if matched:
                    validated_data['assigned_engineer'] = matched
        return super().update(instance, validated_data)
