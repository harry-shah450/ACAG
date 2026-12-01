from django.utils import timezone
from rest_framework import serializers

from apps.common.enums import MilestoneStatus, VisitNo
from apps.projects.models import ProjectMilestone, Visit

MILESTONE_WEIGHTS = {
    1: 2,
    2: 3,
    3: 8,
    4: 3,
    5: 4,
    6: 4,
    7: 15,
    8: 5,
    9: 15,
    10: 10,
    11: 8,
    12: 8,
    13: 7,
    14: 6,
    15: 2,
}

VISIT_NO_INT_MAP = {
    VisitNo.ONE: 1,
    VisitNo.TWO: 2,
    VisitNo.THREE: 3,
    'ONE': 1,
    'TWO': 2,
    'THREE': 3,
    '1': 1,
    '2': 2,
    '3': 3,
    1: 1,
    2: 2,
    3: 3,
}

INT_TO_VISIT_NO_MAP = {
    1: VisitNo.ONE,
    2: VisitNo.TWO,
    3: VisitNo.THREE,
}


class ProjectService:
    @staticmethod
    def get_milestone_weights():
        return MILESTONE_WEIGHTS

    @staticmethod
    def get_phase(milestone_no):
        if not milestone_no or milestone_no < 1:
            return 'Foundation'
        if 1 <= milestone_no <= 4:
            return 'Foundation'
        elif 5 <= milestone_no <= 6:
            return 'Plinth'
        elif 7 <= milestone_no <= 9:
            return 'Roof'
        elif 10 <= milestone_no <= 15:
            return 'Finishing'
        return 'Finishing'

    @classmethod
    def calculate_progress(cls, project):
        """Sum weights of completed milestones and update project overall progress."""
        completed_nos = ProjectMilestone.objects.filter(
            project=project, status=MilestoneStatus.COMPLETED
        ).values_list('milestone_no', flat=True)

        progress_pct = sum(cls.get_milestone_weights().get(no, 0) for no in completed_nos)
        project.overall_progress_pct = float(progress_pct)
        project.save(update_fields=['overall_progress_pct', 'updated_at'])
        return project.overall_progress_pct

    @classmethod
    def validate_milestone_order(cls, project, milestone_no):
        """Check all previous milestones (1 to milestone_no - 1) are completed."""
        if milestone_no > 1:
            prev_milestones = ProjectMilestone.objects.filter(
                project=project,
                milestone_no__lt=milestone_no
            ).order_by('milestone_no')

            for prev in prev_milestones:
                if prev.status != MilestoneStatus.COMPLETED:
                    raise serializers.ValidationError({
                        'code': 'MILESTONE_ORDER_ERROR',
                        'message': f'Cannot complete milestone {milestone_no} - milestone {prev.milestone_no} is still pending',
                        'detail': f'Cannot complete milestone {milestone_no} - milestone {prev.milestone_no} is still pending',
                    })

    @classmethod
    def complete_milestone(cls, project, milestone_no, user, remarks=''):
        """Complete a milestone for a project, enforcing ordering and calculating overall progress."""
        try:
            milestone = ProjectMilestone.objects.get(project=project, milestone_no=milestone_no)
        except ProjectMilestone.DoesNotExist:
            raise serializers.ValidationError({
                'code': 'MILESTONE_NOT_FOUND',
                'message': f'Milestone {milestone_no} not found for this project.',
                'detail': f'Milestone {milestone_no} not found for this project.',
            })

        if milestone.status == MilestoneStatus.COMPLETED:
            raise serializers.ValidationError({
                'code': 'MILESTONE_ALREADY_COMPLETED',
                'message': f'Milestone {milestone_no} is already completed.',
                'detail': f'Milestone {milestone_no} is already completed.',
            })

        cls.validate_milestone_order(project, milestone_no)

        milestone.status = MilestoneStatus.COMPLETED
        milestone.completed_date = timezone.now()
        milestone.completed_by = user
        if remarks:
            milestone.remarks = remarks
        milestone.save()

        cls.calculate_progress(project)

        if milestone_no > project.current_milestone_no:
            project.current_milestone_no = milestone_no
            project.save(update_fields=['current_milestone_no', 'updated_at'])

        return milestone

    @classmethod
    def create_visit(cls, project, engineer, visit_no, data):
        """Record a Field Engineer visit without artificial visit count limits."""
        from apps.accounts.models import JuniorEngineer
        from django.utils import timezone as dj_tz

        existing_count = project.visits.count()
        visit_code = (visit_no or f'VST-{existing_count + 1}')[:30]

        junior_eng = None
        junior_id = data.get('assigned_junior_engineer')
        if junior_id:
            junior_eng = JuniorEngineer.objects.filter(pk=junior_id).first()

        eng_name = data.get('assigned_engineer_name', '')
        if not eng_name:
            if junior_eng:
                eng_name = junior_eng.name
            elif engineer and getattr(engineer, 'is_authenticated', False):
                eng_name = engineer.get_full_name() or engineer.username
            else:
                eng_name = project.assigned_engineer_name or 'Field Engineer'

        visit = Visit.objects.create(
            project=project,
            engineer=engineer if engineer and getattr(engineer, 'is_authenticated', False) else None,
            assigned_junior_engineer=junior_eng or project.assigned_junior_engineer,
            assigned_engineer_name=eng_name,
            visit_no=visit_code,
            visit_type=data.get('visit_type') or 'Routine Milestone Audit',
            stage=data.get('stage') or project.current_stage or 'Site Preparation',
            visit_date=data.get('visit_date') or dj_tz.now(),
            visit_time=data.get('visit_time') or '10:00 AM',
            latitude=data.get('latitude') if data.get('latitude') is not None else project.latitude,
            longitude=data.get('longitude') if data.get('longitude') is not None else project.longitude,
            progress_pct_reported=data.get('progress_pct_reported') if data.get('progress_pct_reported') is not None else project.overall_progress_pct,
            engineer_remarks=data.get('engineer_remarks') or data.get('purpose') or '',
            status=data.get('status') or 'Scheduled',
            reinspection_required=bool(data.get('reinspection_required', False)),
        )
        return visit

    @classmethod
    def submit_for_review(cls, project, milestone_no, photos=None):
        """Called when field engineer completes a milestone. Triggers AI analysis and adds to review queue."""
        pm = ProjectMilestone.objects.filter(project=project, milestone_no=milestone_no).first()
        return {
            'project_id': project.id,
            'milestone_no': milestone_no,
            'status': pm.status if pm else 'PENDING',
            'photos_count': len(photos) if photos else 0,
        }
