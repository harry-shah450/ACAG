"""Idempotent management command to populate realistic ACAG Punjab demo data."""

from datetime import timedelta
from decimal import Decimal
import os
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw

from apps.accounts.account_linking import compute_cnic_hash
from apps.accounts.models import EngineerProfile, JuniorEngineer, User
from apps.common.enums import (
    AuditAction,
    ComplianceStatus,
    HandoverStatus,
    HSECheckAnswer,
    HSECheckItem,
    MaterialType,
    MilestoneStatus,
    NotificationPriority,
    NotificationType,
    ProjectType,
    QualityGrade,
    ReviewDecision,
    UserRole,
    VisitNo,
)
from apps.common.models import AuditLog, Notification
from apps.compliance.models import ESSCheck, ESSInspection, HSECheck, SafetyIncident
from apps.handover.models import Handover
from apps.handover.services import HandoverService
from apps.projects.models import (
    EngineerRating,
    MaterialRate,
    Photo,
    Project,
    ProjectMilestone,
    Visit,
)
from apps.projects.services import ProjectService
from apps.review.models import AIResult, Review
from seeds.seed_data import (
    ensure_admin_user,
    seed_divisions,
    seed_milestones,
    seed_soil_reference,
)


DEMO_ENGINEERS = [
    ('Muhammad Kamran', '35202-9100001-1', '+923009100001', 'kamran.engr@acag-demo.pk', 'B.Sc Civil Engineering', 'M.Sc Structural Engineering', 'Lahore', 'Lahore'),
    ('Ayesha Siddiqa', '35202-9100002-2', '+923009100002', 'ayesha.engr@acag-demo.pk', 'B.Sc Civil Engineering', 'MS Construction Management', 'Rawalpindi', 'Rawalpindi'),
    ('Hamza Tariq', '35202-9100003-3', '+923009100003', 'hamza.engr@acag-demo.pk', 'BS Civil Engineering', '', 'Sargodha', 'Sargodha'),
    ('Bilal Mahmood', '35202-9100004-4', '+923009100004', 'bilal.engr@acag-demo.pk', 'B.Sc Civil Engineering', '', 'Multan', 'Multan'),
    ('Sanaullah Warraich', '35202-9100005-5', '+923009100005', 'sanaullah.engr@acag-demo.pk', 'B.Sc Civil Engineering', 'M.Sc Water Resource Engineering', 'Faisalabad', 'Faisalabad'),
    ('Faisal Nadeem', '35202-9100006-6', '+923009100006', 'faisal.engr@acag-demo.pk', 'BS Civil Engineering', '', 'Gujranwala', 'Gujranwala'),
    ('Zainab Qureshi', '35202-9100007-7', '+923009100007', 'zainab.engr@acag-demo.pk', 'B.Sc Civil Engineering', 'MS Geotechnical Engineering', 'Bahawalpur', 'Bahawalpur'),
    ('Usman Ghani', '35202-9100008-8', '+923009100008', 'usman.engr@acag-demo.pk', 'B.Sc Civil Engineering', '', 'Sahiwal', 'Sahiwal'),
    ('Tariq Mehmood', '35202-9100009-9', '+923009100009', 'tariq.engr@acag-demo.pk', 'BS Civil Technology', '', 'D.G. Khan', 'D.G. Khan'),
    ('Nadia Parveen', '35202-9100010-2', '+923009100010', 'nadia.engr@acag-demo.pk', 'B.Sc Civil Engineering', 'M.Sc Environmental Engineering', 'Gujrat', 'Gujrat'),
]


DEMO_HOUSES = [
    {
        'case_id': 'ACAG-DEMO-001',
        'owner_name': 'Haji Abdul Rashid',
        'owner_cnic': '35202-4110001-1',
        'owner_phone': '+923214110001',
        'owner_email': 'rashid.owner@acag-demo.pk',
        'division': 'Lahore',
        'district': 'Lahore',
        'tehsil': 'Model Town',
        'uc': 'UC-42',
        'address': 'House 14-B, Green Town Extension, Model Town, Lahore',
        'lat': 31.4826,
        'lng': 74.3162,
        'project_type': ProjectType.COMPLETED_HOME,
        'area': 780.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('1500000.00'),
        'status': 'Completed',
        'stage': 'Handover Ready',
        'completed_milestones': 15,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.COMPLETED,
        'site_risk': False,
        'photo_file': 'demo_house_01.png',
        'scene': 'completed_elevation',
    },
    {
        'case_id': 'ACAG-DEMO-002',
        'owner_name': 'Muhammad Aslam Malik',
        'owner_cnic': '37405-4110002-3',
        'owner_phone': '+923214110002',
        'owner_email': 'aslam.owner@acag-demo.pk',
        'division': 'Rawalpindi',
        'district': 'Rawalpindi',
        'tehsil': 'Taxila',
        'uc': 'UC-18',
        'address': 'Mohallah Muslimabad, Tehsil Taxila, Rawalpindi',
        'lat': 33.7463,
        'lng': 72.8397,
        'project_type': ProjectType.COMPLETED_HOME,
        'area': 740.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('1500000.00'),
        'status': 'Completed',
        'stage': 'House Construction Completed',
        'completed_milestones': 15,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.COMPLETED,
        'site_risk': False,
        'photo_file': 'demo_house_02.png',
        'scene': 'completed_elevation',
    },
    {
        'case_id': 'ACAG-DEMO-003',
        'owner_name': 'Shazia Bibi',
        'owner_cnic': '38403-4110003-2',
        'owner_phone': '+923214110003',
        'owner_email': 'shazia.owner@acag-demo.pk',
        'division': 'Sargodha',
        'district': 'Sargodha',
        'tehsil': 'Sargodha City',
        'uc': 'UC-09',
        'address': 'Chak 47 NB, Tehsil Sargodha City, Sargodha',
        'lat': 32.0836,
        'lng': 72.6711,
        'project_type': ProjectType.COMPLETED_HOME,
        'area': 795.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('1425000.00'),
        'status': 'Approved',
        'stage': 'House Construction Completed',
        'completed_milestones': 15,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.COMPLETED,
        'site_risk': False,
        'photo_file': 'demo_house_03.png',
        'scene': 'finishing',
    },
    {
        'case_id': 'ACAG-DEMO-004',
        'owner_name': 'Ghulam Abbas Sial',
        'owner_cnic': '36302-4110004-5',
        'owner_phone': '+923214110004',
        'owner_email': 'abbas.owner@acag-demo.pk',
        'division': 'Multan',
        'district': 'Multan',
        'tehsil': 'Multan Saddar',
        'uc': 'UC-27',
        'address': 'Basti Malook Road, Mauza Qadirpur, Multan',
        'lat': 30.1575,
        'lng': 71.5249,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 760.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('1200000.00'),
        'status': 'In Progress',
        'stage': 'Electrical & Plumbing Completed',
        'completed_milestones': 12,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': False,
        'photo_file': 'demo_house_04.png',
        'scene': 'finishing_ppe_ok',
    },
    {
        'case_id': 'ACAG-DEMO-005',
        'owner_name': 'Rana Imtiaz Ahmed',
        'owner_cnic': '33100-4110005-7',
        'owner_phone': '+923214110005',
        'owner_email': 'imtiaz.owner@acag-demo.pk',
        'division': 'Faisalabad',
        'district': 'Faisalabad',
        'tehsil': 'Jaranwala',
        'uc': 'UC-15',
        'address': 'Chak 122 GB, Jaranwala Road, Faisalabad',
        'lat': 31.4504,
        'lng': 73.1350,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 720.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('1050000.00'),
        'status': 'In Progress',
        'stage': 'Plastering Completed',
        'completed_milestones': 10,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.PENDING,
        'quality_status': ComplianceStatus.COMPLETED,
        'site_risk': True,
        'photo_file': 'demo_house_05.png',
        'scene': 'plaster_crack',
    },
    {
        'case_id': 'ACAG-DEMO-006',
        'owner_name': 'Chaudhry Waseem Akram',
        'owner_cnic': '34101-4110006-9',
        'owner_phone': '+923214110006',
        'owner_email': 'waseem.owner@acag-demo.pk',
        'division': 'Gujranwala',
        'district': 'Gujranwala',
        'tehsil': 'Kamoke',
        'uc': 'UC-31',
        'address': 'Eminabad More, Tehsil Kamoke, Gujranwala',
        'lat': 32.1877,
        'lng': 74.1945,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 800.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('900000.00'),
        'status': 'In Progress',
        'stage': 'Roof Slab (RCC) Cast Completed',
        'completed_milestones': 8,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': False,
        'photo_file': 'demo_house_06.png',
        'scene': 'roof_ppe_warning',
    },
    {
        'case_id': 'ACAG-DEMO-007',
        'owner_name': 'Mai Rukhsana Kausar',
        'owner_cnic': '31202-4110007-4',
        'owner_phone': '+923214110007',
        'owner_email': 'rukhsana.owner@acag-demo.pk',
        'division': 'Bahawalpur',
        'district': 'Bahawalpur',
        'tehsil': 'Ahmadpur East',
        'uc': 'UC-12',
        'address': 'Basti Khairpur Dahha, Ahmadpur East, Bahawalpur',
        'lat': 29.3544,
        'lng': 71.6911,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 680.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('750000.00'),
        'status': 'Re-Visit',
        'stage': 'Plinth Filling & Compaction Completed',
        'completed_milestones': 6,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.PENDING,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': True,
        'photo_file': 'demo_house_07.png',
        'scene': 'spallation',
    },
    {
        'case_id': 'ACAG-DEMO-008',
        'owner_name': 'Sajid Hussain Bhatti',
        'owner_cnic': '36502-4110008-1',
        'owner_phone': '+923214110008',
        'owner_email': 'sajid.owner@acag-demo.pk',
        'division': 'Sahiwal',
        'district': 'Sahiwal',
        'tehsil': 'Chichawatni',
        'uc': 'UC-06',
        'address': 'Chak 109/12-L, Tehsil Chichawatni, Sahiwal',
        'lat': 30.6682,
        'lng': 73.1114,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 650.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('450000.00'),
        'status': 'In Progress',
        'stage': 'Foundation Backfilling Completed',
        'completed_milestones': 4,
        'plans_status': ComplianceStatus.COMPLETED,
        'env_status': ComplianceStatus.COMPLETED,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': False,
        'photo_file': 'demo_house_08.png',
        'scene': 'foundation_blur',
    },
    {
        'case_id': 'ACAG-DEMO-009',
        'owner_name': 'Allah Ditta Leghari',
        'owner_cnic': '32102-4110009-3',
        'owner_phone': '+923214110009',
        'owner_email': 'leghari.owner@acag-demo.pk',
        'division': 'D.G. Khan',
        'district': 'D.G. Khan',
        'tehsil': 'Kot Chutta',
        'uc': 'UC-21',
        'address': 'Mouza Mana Ahmadani, Kot Chutta, D.G. Khan',
        'lat': 30.0489,
        'lng': 70.6455,
        'project_type': ProjectType.UNDER_CONSTRUCTION,
        'area': 620.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('300000.00'),
        'status': 'Approved',
        'stage': 'Excavation Completed',
        'completed_milestones': 2,
        'plans_status': ComplianceStatus.PENDING,
        'env_status': ComplianceStatus.PENDING,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': False,
        'photo_file': 'demo_house_09.png',
        'scene': 'excavation',
    },
    {
        'case_id': 'ACAG-DEMO-010',
        'owner_name': 'Khalid Mehmood Gondal',
        'owner_cnic': '34201-4110010-5',
        'owner_phone': '+923214110010',
        'owner_email': 'khalid.owner@acag-demo.pk',
        'division': 'Gujrat',
        'district': 'Gujrat',
        'tehsil': 'Kharian',
        'uc': 'UC-14',
        'address': 'Plot 09, Dinga Road, Tehsil Kharian, Gujrat',
        'lat': 32.5731,
        'lng': 74.1005,
        'project_type': ProjectType.VACANT_PLOT,
        'area': 750.0,
        'loan_approved': Decimal('1500000.00'),
        'loan_disbursed': Decimal('150000.00'),
        'status': 'Pending',
        'stage': 'Site Preparation / Layout Marking',
        'completed_milestones': 0,
        'plans_status': ComplianceStatus.PENDING,
        'env_status': ComplianceStatus.PENDING,
        'quality_status': ComplianceStatus.PENDING,
        'site_risk': False,
        'photo_file': 'demo_house_10.png',
        'scene': 'vacant_plot',
    },
]


class Command(BaseCommand):
    help = 'Idempotently populate realistic ACAG Punjab demo data across all modules.'

    def _generate_demo_photo(self, out_path: Path, title: str, subtitle: str, scene: str):
        img = Image.new('RGB', (800, 600), (226, 232, 240))
        draw = ImageDraw.Draw(img)

        # Sky and ground
        draw.rectangle([0, 0, 800, 360], fill=(191, 219, 254))
        draw.rectangle([0, 360, 800, 600], fill=(214, 211, 209))

        # Draw scene-specific construction illustration matching AI bounding box coordinates
        if scene in ('completed_elevation', 'finishing', 'finishing_ppe_ok'):
            # Single storey brick/plaster ACAG home
            draw.rectangle([160, 210, 640, 440], fill=(248, 250, 252), outline=(51, 65, 85), width=4)
            draw.rectangle([140, 190, 660, 215], fill=(6, 78, 59), outline=(6, 78, 59))
            draw.rectangle([360, 300, 440, 440], fill=(120, 53, 15), outline=(51, 65, 85), width=3)
            draw.rectangle([205, 260, 315, 340], fill=(147, 197, 253), outline=(51, 65, 85), width=3)
            draw.rectangle([485, 260, 595, 340], fill=(147, 197, 253), outline=(51, 65, 85), width=3)
            if scene == 'finishing_ppe_ok':
                # Compliant worker wearing yellow helmet & green safety vest at ~x=0.40..0.52, y=0.18..0.55
                draw.ellipse([338, 112, 445, 180], fill=(250, 204, 21), outline=(161, 98, 7), width=3)
                draw.rectangle([340, 185, 445, 330], fill=(21, 128, 61), outline=(6, 78, 59), width=3)
        elif scene in ('plaster_crack', 'spallation'):
            # Masonry / concrete wall with visible crack or exposed spallation defect
            draw.rectangle([100, 140, 700, 460], fill=(180, 130, 100), outline=(68, 64, 60), width=4)
            for row in range(160, 450, 40):
                draw.line([100, row, 700, row], fill=(120, 113, 108), width=2)
            if scene == 'plaster_crack':
                # Crack aligned to [0.28, 0.45, 0.25, 0.22] -> x:224..424, y:270..402
                draw.line([250, 275, 295, 325, 275, 355, 385, 395], fill=(127, 29, 29), width=7)
            else:
                # Exposed spallation aligned to [0.52, 0.36, 0.24, 0.24] -> x:416..608, y:216..360
                draw.rectangle([425, 225, 595, 350], fill=(87, 83, 78), outline=(185, 28, 28), width=4)
                for rx in range(445, 585, 28):
                    draw.line([rx, 230, rx, 345], fill=(220, 38, 38), width=3)
        elif scene in ('roof_ppe_warning',):
            # RCC slab under construction with worker without helmet at [0.35, 0.16, 0.20, 0.24]
            draw.rectangle([120, 240, 680, 450], fill=(203, 213, 225), outline=(71, 85, 105), width=4)
            draw.rectangle([100, 215, 700, 245], fill=(100, 116, 139), outline=(51, 65, 85), width=3)
            draw.ellipse([300, 105, 415, 195], fill=(254, 215, 170), outline=(180, 83, 9), width=3)
            draw.rectangle([295, 195, 420, 330], fill=(59, 130, 246), outline=(30, 64, 175), width=3)
        else:
            # Foundation / excavation / vacant plot layout
            draw.rectangle([120, 330, 680, 470], fill=(120, 85, 58), outline=(69, 26, 3), width=4)
            draw.rectangle([160, 300, 640, 360], fill=(148, 163, 184), outline=(51, 65, 85), width=3)

        # Crisp Govt Green stamp footer
        draw.rectangle([0, 520, 800, 600], fill=(6, 78, 59))
        draw.text((24, 536), f'ACAG FIELD TELEMETRY | {title}', fill=(255, 255, 255))
        draw.text((24, 562), subtitle, fill=(167, 243, 208))

        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path, format='PNG')

    def handle(self, *args, **options):
        with transaction.atomic():
            # 1. Fix any legacy 'Sarkodha' spelling in DB without touching valid records
            sarkodha_fixed = (
                Project.objects.filter(division__iexact='Sarkodha').update(division='Sargodha')
                + Project.objects.filter(district__iexact='Sarkodha').update(district='Sargodha')
            )
            User.objects.filter(division__iexact='Sarkodha').update(division='Sargodha')
            User.objects.filter(district__iexact='Sarkodha').update(district='Sargodha')

            # 2. Ensure core references and admin/reviewer accounts
            admin_user, _ = ensure_admin_user()
            seed_divisions()
            seed_milestones()
            seed_soil_reference()

            reviewer_user, _ = User.objects.update_or_create(
                username='demo_reviewer',
                defaults={
                    'email': 'reviewer@acag-demo.pk',
                    'first_name': 'Saima',
                    'last_name': 'Javed',
                    'role': UserRole.BACKEND_REVIEW_ENGINEER,
                    'phone': '+923009200099',
                    'division': 'Lahore',
                    'district': 'Lahore',
                    'is_active': True,
                },
            )
            reviewer_user.set_password('Demo@1234')
            reviewer_user.save(update_fields=['password'])

            # 3. Seed 10 realistic Field Engineers (JuniorEngineer + linked User + EngineerProfile)
            seeded_engineers = []
            max_sr = (
                JuniorEngineer.objects.order_by('-sr_no').values_list('sr_no', flat=True).first()
                or 0
            )
            next_sr = max(101, max_sr + 1)

            for idx, (name, cnic, phone, email, deg16, deg18, division, district) in enumerate(
                DEMO_ENGINEERS, start=1
            ):
                parts = name.split()
                eng_username = f'demo_eng_{idx:02d}'
                eng_user, _ = User.objects.update_or_create(
                    username=eng_username,
                    defaults={
                        'email': email,
                        'first_name': parts[0],
                        'last_name': ' '.join(parts[1:]) if len(parts) > 1 else 'Engineer',
                        'role': UserRole.FIELD_ENGINEER,
                        'phone': phone,
                        'division': division,
                        'district': district,
                        'is_active': True,
                    },
                )
                eng_user.set_password('Demo@1234')
                eng_user.save(update_fields=['password'])

                EngineerProfile.objects.update_or_create(
                    user=eng_user,
                    defaults={
                        'employee_code': f'ENG-DEMO-{idx:02d}',
                        'assigned_division': division,
                        'assigned_districts': [district],
                    },
                )

                existing_je = JuniorEngineer.objects.filter(cnic=cnic).first()
                sr_val = existing_je.sr_no if existing_je else next_sr
                if not existing_je:
                    next_sr += 1

                je, _ = JuniorEngineer.objects.update_or_create(
                    cnic=cnic,
                    defaults={
                        'user': eng_user,
                        'sr_no': sr_val,
                        'name': name,
                        'email': email,
                        'phone': phone,
                        'degree_16': deg16,
                        'degree_18': deg18,
                        'division': division,
                        'assigned_district': district,
                        'is_active': True,
                    },
                )
                seeded_engineers.append((je, eng_user))

            # 4. Seed 10 Houses / Projects, Beneficiaries, 15 Milestones, Visits, Photos & AI Results
            now = timezone.now()
            media_root = Path(settings.MEDIA_ROOT)
            seeded_projects = []
            visits_by_project = {}
            photos_by_project = {}

            for idx, item in enumerate(DEMO_HOUSES, start=1):
                je, eng_user = seeded_engineers[idx - 1]
                owner_parts = item['owner_name'].split()
                cnic_hash = compute_cnic_hash(item['owner_cnic'])

                owner_user, _ = User.objects.update_or_create(
                    username=f'demo_owner_{idx:02d}',
                    defaults={
                        'email': item['owner_email'],
                        'first_name': owner_parts[0],
                        'last_name': ' '.join(owner_parts[1:]) if len(owner_parts) > 1 else 'Beneficiary',
                        'role': UserRole.HOUSE_OWNER,
                        'phone': item['owner_phone'],
                        'cnic_hash': cnic_hash,
                        'division': item['division'],
                        'district': item['district'],
                        'is_active': True,
                    },
                )
                owner_user.set_password('Demo@1234')
                owner_user.save(update_fields=['password'])

                project, _ = Project.objects.update_or_create(
                    case_id=item['case_id'],
                    defaults={
                        'owner_name': item['owner_name'],
                        'owner_phone': item['owner_phone'],
                        'owner_cnic': item['owner_cnic'],
                        'owner_cnic_hash': cnic_hash,
                        'owner_email': item['owner_email'],
                        'division': item['division'],
                        'district': item['district'],
                        'tehsil': item['tehsil'],
                        'union_council': item['uc'],
                        'address': item['address'],
                        'latitude': item['lat'],
                        'longitude': item['lng'],
                        'project_type': item['project_type'],
                        'plot_size_marla': 5.0,
                        'covered_area_sqft': item['area'],
                        'floors': 1,
                        'loan_approved': item['loan_approved'],
                        'loan_disbursed': item['loan_disbursed'],
                        'loan_status': 'Disbursed' if item['loan_disbursed'] >= item['loan_approved'] else 'Tranche Active',
                        'loan_application_date': (now - timedelta(days=90 - idx * 4)).date(),
                        'status': item['status'],
                        'current_stage': item['stage'],
                        'start_date': (now - timedelta(days=75 - idx * 3)).date(),
                        'expected_completion_date': (now + timedelta(days=30 + idx * 10)).date(),
                        'stage_start_date': (now - timedelta(days=12)).date(),
                        'last_inspection_date': (now - timedelta(days=2)).date(),
                        'next_inspection_date': (now + timedelta(days=7)).date(),
                        'assigned_engineer': eng_user,
                        'assigned_junior_engineer': je,
                        'assigned_engineer_name': f'Engr. {je.name}',
                        'plans_status': item['plans_status'],
                        'environment_status': item['env_status'],
                        'quality_status': item['quality_status'],
                        'site_risk_flag': item['site_risk'],
                        'remarks': f'Verified ACAG field supervision by Engr. {je.name} ({item["district"]}).',
                    },
                )

                # Milestones 1..15
                done_count = item['completed_milestones']
                for m_no in range(1, 16):
                    if m_no <= done_count:
                        m_status = MilestoneStatus.COMPLETED
                        m_date = now - timedelta(days=max(1, (16 - m_no) * 3))
                        m_by = eng_user
                        m_remarks = f'Milestone {m_no} inspected on site by Engr. {je.name}.'
                    elif m_no == done_count + 1 and done_count < 15:
                        m_status = MilestoneStatus.IN_PROGRESS
                        m_date = None
                        m_by = None
                        m_remarks = 'Work currently in progress.'
                    else:
                        m_status = MilestoneStatus.PENDING
                        m_date = None
                        m_by = None
                        m_remarks = ''

                    ProjectMilestone.objects.update_or_create(
                        project=project,
                        milestone_no=m_no,
                        defaults={
                            'status': m_status,
                            'completed_date': m_date,
                            'completed_by': m_by,
                            'remarks': m_remarks,
                        },
                    )

                ProjectService.calculate_progress(project)
                project.current_milestone_no = max(1, done_count)
                project.save(update_fields=['current_milestone_no'])

                # Visits
                v1, _ = Visit.objects.update_or_create(
                    project=project,
                    visit_no=VisitNo.ONE,
                    defaults={
                        'engineer': eng_user,
                        'assigned_junior_engineer': je,
                        'assigned_engineer_name': f'Engr. {je.name}',
                        'visit_type': 'Construction Inspection',
                        'stage': item['stage'],
                        'visit_date': now - timedelta(days=max(2, idx)),
                        'visit_time': '10:30 AM',
                        'latitude': item['lat'],
                        'longitude': item['lng'],
                        'progress_pct_reported': project.overall_progress_pct,
                        'engineer_remarks': f'On-site measurement & concrete quality verified by Engr. {je.name}.',
                        'status': 'Re-Visit' if item['status'] == 'Re-Visit' else ('Completed' if done_count > 0 else 'Scheduled'),
                        'admin_approved': done_count >= 12,
                        'reinspection_required': item['status'] == 'Re-Visit',
                    },
                )
                project_visits = [v1]
                if done_count >= 8:
                    v2, _ = Visit.objects.update_or_create(
                        project=project,
                        visit_no=VisitNo.TWO,
                        defaults={
                            'engineer': eng_user,
                            'assigned_junior_engineer': je,
                            'assigned_engineer_name': f'Engr. {je.name}',
                            'visit_type': 'Routine Milestone Audit',
                            'stage': item['stage'],
                            'visit_date': now + timedelta(days=idx),
                            'visit_time': '02:00 PM',
                            'latitude': item['lat'],
                            'longitude': item['lng'],
                            'progress_pct_reported': project.overall_progress_pct,
                            'engineer_remarks': 'Follow-up roof & finishing verification scheduled.',
                            'status': 'Completed' if done_count >= 15 else 'Scheduled',
                            'admin_approved': done_count >= 15,
                            'reinspection_required': False,
                        },
                    )
                    project_visits.append(v2)
                visits_by_project[project.id] = project_visits

                # Photo + PNG Generation
                rel_photo_path = f'/media/demo_photos/{item["photo_file"]}'
                abs_photo_path = media_root / 'demo_photos' / item['photo_file']
                self._generate_demo_photo(
                    abs_photo_path,
                    f'{item["case_id"]} - {item["district"]}',
                    f'{item["stage"]} | Area: {int(item["area"])} sq.ft | Engr. {je.name}',
                    item['scene'],
                )

                photo_m_no = max(1, done_count)
                photo, _ = Photo.objects.update_or_create(
                    project=project,
                    image_ref=rel_photo_path,
                    defaults={
                        'visit': v1,
                        'milestone_no': photo_m_no,
                        'latitude': item['lat'],
                        'longitude': item['lng'],
                        'gps_accuracy_m': 3.8 + (idx * 0.2),
                        'captured_at': now - timedelta(hours=idx * 6),
                        'uploaded_by': eng_user,
                    },
                )
                photos_by_project[project.id] = photo

                # AIResult matching real mobile/dashboard formats
                if item['scene'] == 'finishing_ppe_ok':
                    ai_payload = {
                        'stage_match_confidence': 96.2,
                        'blur_score': 89.0,
                        'is_blurred': False,
                        'proposed_grade': QualityGrade.GOOD,
                        'confidence_score': 94.5,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'labels': ['Worker', 'Helmet', 'Safety-Vest'],
                            'hazards': [],
                            'photos': [
                                {
                                    'detections': [
                                        {
                                            'class_name': 'Helmet',
                                            'bbox_normalized': [0.42, 0.18, 0.14, 0.12],
                                            'confidence': 0.94,
                                        }
                                    ]
                                }
                            ],
                        },
                    }
                elif item['scene'] == 'plaster_crack':
                    ai_payload = {
                        'stage_match_confidence': 91.0,
                        'blur_score': 82.0,
                        'is_blurred': False,
                        'proposed_grade': QualityGrade.NOT_SATISFACTORY,
                        'confidence_score': 88.4,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'hazards': ['Crack'],
                            'labels': ['Crack'],
                            'photos': [
                                {
                                    'detections': [
                                        {
                                            'class_name': 'crack',
                                            'bbox_normalized': [0.28, 0.45, 0.25, 0.22],
                                            'confidence': 0.88,
                                        }
                                    ]
                                }
                            ],
                        },
                    }
                elif item['scene'] == 'roof_ppe_warning':
                    ai_payload = {
                        'stage_match_confidence': 90.5,
                        'blur_score': 85.0,
                        'is_blurred': False,
                        'proposed_grade': QualityGrade.SATISFACTORY,
                        'confidence_score': 86.2,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'labels': ['Worker'],
                            'hazards': ['missing_helmet'],
                            'ppe_detections': [
                                {
                                    'class_name': 'no-helmet',
                                    'bbox_normalized': [0.35, 0.16, 0.20, 0.24],
                                    'confidence': 0.86,
                                }
                            ],
                        },
                    }
                elif item['scene'] == 'spallation':
                    ai_payload = {
                        'stage_match_confidence': 89.0,
                        'blur_score': 81.0,
                        'is_blurred': False,
                        'proposed_grade': QualityGrade.NOT_SATISFACTORY,
                        'confidence_score': 91.2,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'hazards': ['Spallation'],
                            'photos': [
                                {
                                    'detections': [
                                        {
                                            'class_name': 'spall',
                                            'bbox_normalized': [0.52, 0.36, 0.24, 0.24],
                                            'confidence': 0.91,
                                        }
                                    ]
                                }
                            ],
                        },
                    }
                elif item['scene'] == 'foundation_blur':
                    ai_payload = {
                        'stage_match_confidence': 72.0,
                        'blur_score': 31.4,
                        'is_blurred': True,
                        'proposed_grade': QualityGrade.SATISFACTORY,
                        'confidence_score': 74.0,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'hazards': ['blurry'],
                        },
                    }
                else:
                    ai_payload = {
                        'stage_match_confidence': 97.4,
                        'blur_score': 93.0,
                        'is_blurred': False,
                        'proposed_grade': QualityGrade.VERY_GOOD,
                        'confidence_score': 96.0,
                        'model_version': 'yolov8-acag-v2.1',
                        'defects_json': {
                            'labels': ['Single-Storey', 'Approved Spec'],
                            'hazards': [],
                            'resolution_status': 'Resolved',
                        },
                    }

                AIResult.objects.update_or_create(photo=photo, defaults=ai_payload)

                # HSECheck & ESSCheck per first visit
                if done_count >= 2:
                    for hse_key, _label in HSECheckItem.choices:
                        ans = (
                            HSECheckAnswer.NO
                            if (idx in (5, 7) and hse_key == HSECheckItem.PPE_WORN)
                            else HSECheckAnswer.YES
                        )
                        HSECheck.objects.update_or_create(
                            visit=v1,
                            item_key=hse_key,
                            defaults={'answer': ans, 'remarks': 'Field inspection check recorded.'},
                        )

                    ESSCheck.objects.update_or_create(
                        visit=v1,
                        defaults={
                            'trees_requiring_permission': False,
                            'near_settlements': False,
                            'near_drainage_nullah': (idx == 7),
                            'blocks_right_of_way': False,
                            'remarks': 'Site drainage buffer flagged near nullah.' if idx == 7 else 'All ESS criteria cleared.',
                        },
                    )

                seeded_projects.append((project, item, je, eng_user, owner_user))

            # 5. ESSInspection records (10-point compliance checklist matching EnvironmentalMonitoring.jsx)
            for idx in range(1, 9):
                proj, item, je, _eu, _ou = seeded_projects[idx - 1]
                is_defective = idx in (5, 7)
                answers = {str(k): 'YES' for k in range(1, 11)}
                item_remarks = {}
                rejected = []
                if idx == 5:
                    answers['2'] = 'NO'
                    answers['6'] = 'NO'
                    item_remarks = {'2': 'Dust masks unavailable during plastering.', '6': 'Brick debris stacked near main path.'}
                    rejected = [{'id': 2, 'text': 'Dust masks worn'}, {'id': 6, 'text': 'Debris cleared'}]
                elif idx == 7:
                    answers['1'] = 'NO'
                    answers['9'] = 'NO'
                    item_remarks = {'1': 'Two masons working without helmets.', '9': 'Cement slurry near drainage channel.'}
                    rejected = [{'id': 1, 'text': 'Mandatory PPE worn'}, {'id': 9, 'text': 'Drainage channel clearance'}]

                yes_cnt = sum(1 for v in answers.values() if v == 'YES')
                no_cnt = sum(1 for v in answers.values() if v == 'NO')
                score = round((yes_cnt / 10) * 100)
                ESSInspection.objects.update_or_create(
                    inspection_code=f'ESS-DEMO-{idx:03d}',
                    defaults={
                        'project': proj,
                        'contractor_mason': f'Ustad Sharif Mason Crew #{idx}',
                        'engineer_name': f'Engr. {je.name}',
                        'stage': proj.current_stage,
                        'inspection_date': (now - timedelta(days=idx)).date(),
                        'answers_json': answers,
                        'item_remarks_json': item_remarks,
                        'yes_count': yes_cnt,
                        'no_count': no_cnt,
                        'na_count': 0,
                        'score': score,
                        'status': 'DEFECTS_REPORTED' if is_defective else 'CLEARED',
                        'rejected_items_json': rejected,
                        'general_remarks': 'Rectification notice issued to contractor.' if is_defective else 'Full 10-point HSE/ESS compliance verified.',
                        'submitted_by': admin_user,
                    },
                )

            # 6. SafetyIncident records
            demo_incidents = [
                ('INC-DEMO-001', seeded_projects[4][0], 'Structural Plaster Cracks', 'Critical', 'Open', 'Hairline & diagonal shrinkage cracks observed in north interior wall after plastering.', ''),
                ('INC-DEMO-002', seeded_projects[5][0], 'Missing safety helmet / PPE (Advisory)', 'High', 'Open', 'Roof slab casting crew spotted without mandatory safety helmets.', ''),
                ('INC-DEMO-003', seeded_projects[6][0], 'Concrete Spallation / Exposed Rebar', 'Critical', 'Open', 'Honeycombing and exposed steel reinforcement at plinth beam corner.', ''),
                ('INC-DEMO-004', seeded_projects[2][0], 'Scaffolding Guardrail Gap', 'Medium', 'Resolved', 'Temporary timber scaffolding lacked perimeter toe-board during exterior finishing.', 'Contractor installed standard MS tubular scaffolding with guardrails.'),
                ('INC-DEMO-005', seeded_projects[3][0], 'Debris Obstruction Near Entrance', 'Low', 'Resolved', 'Loose brick bats blocking rear drainage access.', 'Cleared and hauled to municipal disposal point.'),
                ('INC-DEMO-006', seeded_projects[7][0], 'Unshored Excavation Edge', 'High', 'Open', 'Loose sandy loam soil along east foundation trench needs timber shoring.', ''),
            ]
            for inc_code, proj, issue_type, sev, inc_status, desc, res_notes in demo_incidents:
                SafetyIncident.objects.update_or_create(
                    incident_code=inc_code,
                    defaults={
                        'project': proj,
                        'issue_type': issue_type,
                        'severity': sev,
                        'status': inc_status,
                        'assigned_engineer_name': proj.assigned_engineer_name,
                        'description': desc,
                        'resolution_notes': res_notes,
                        'photo_path': photos_by_project[proj.id].image_ref,
                        'reported_by': admin_user,
                        'resolved_at': now - timedelta(days=2) if inc_status == 'Resolved' else None,
                    },
                )

            for proj, _item, _je, _eu, _ou in seeded_projects:
                open_cnt = SafetyIncident.objects.filter(project=proj, status='Open').count()
                proj.open_safety_issues = open_cnt
                proj.safety_status = 'Critical' if open_cnt > 0 and proj.site_risk_flag else ('Warning' if open_cnt > 0 else 'Safe')
                proj.save(update_fields=['open_safety_issues', 'safety_status'])

            # 7. Human-in-the-Loop Reviews (Approved, Overridden, Rejected, PLUS leave latest completed milestones unreviewed for Review Queue!)
            review_seeds = [
                (seeded_projects[0][0], 1, ReviewDecision.ACCEPTED, QualityGrade.VERY_GOOD, 'Layout dimensions match approved ACAG drawing.', ''),
                (seeded_projects[0][0], 15, ReviewDecision.ACCEPTED, QualityGrade.VERY_GOOD, 'Single-storey front elevation & roof verified complete.', ''),
                (seeded_projects[1][0], 15, ReviewDecision.ACCEPTED, QualityGrade.GOOD, 'Final finishing & clean compound verified.', ''),
                (seeded_projects[2][0], 15, ReviewDecision.ACCEPTED, QualityGrade.GOOD, 'Ready for utility check and handover.', ''),
                (seeded_projects[3][0], 5, ReviewDecision.ACCEPTED, QualityGrade.VERY_GOOD, 'DPC bitumen membrane properly laid.', ''),
                (seeded_projects[4][0], 6, ReviewDecision.OVERRIDDEN, QualityGrade.SATISFACTORY, 'Overrode AI advisory: compaction test cube passed at 96%.', ''),
                (seeded_projects[6][0], 5, ReviewDecision.REJECTED, QualityGrade.NOT_SATISFACTORY, 'Plinth corner shows exposed rebar honeycombing.', 'Chip loose aggregate, apply bonding agent, and re-grout plinth beam corner before masonry.'),
            ]
            for proj, m_no, dec, grade, rem, rect in review_seeds:
                Review.objects.update_or_create(
                    project=proj,
                    milestone_no=m_no,
                    defaults={
                        'reviewer': reviewer_user,
                        'decision': dec,
                        'final_grade': grade,
                        'remarks': rem,
                        'rectification_text': rect,
                    },
                )

            # NOTE: On projects 4 (M12), 5 (M10), 6 (M8), 7 (M6), 8 (M4), those latest completed milestones
            # intentionally do NOT have a Review row yet so they appear in GET /review/queue/ for HITL!

            # 8. Handovers across all 3 workflow statuses + Mobile Module 05 elevation AI & ratings
            for idx, (proj, item, _je, eng_user, owner_user) in enumerate(seeded_projects[:7], start=1):
                if idx in (1, 2):
                    ho_status = HandoverStatus.HANDED_OVER
                    elec = gas = drain = water = True
                    ben_at = now - timedelta(days=idx)
                    ben_by = owner_user
                    eng_at = now - timedelta(days=idx)
                    eng_by = eng_user
                    ho_date = now - timedelta(days=idx)
                    rating = 5 if idx == 1 else 4
                    elev = {
                        'is_single_storey': True,
                        'stories': 1,
                        'estimated_area_sqft': int(item['area']),
                        'roof_completed': True,
                        'roof_type': 'RCC Slab',
                        'confidence': 0.96,
                        'photo_url': photos_by_project[proj.id].image_ref,
                    }
                elif idx == 3:
                    ho_status = HandoverStatus.PENDING_HANDOVER
                    elec = gas = water = True
                    drain = False
                    ben_at = now - timedelta(hours=18)
                    ben_by = owner_user
                    eng_at = None
                    eng_by = None
                    ho_date = None
                    rating = 5
                    elev = {
                        'is_single_storey': True,
                        'stories': 1,
                        'estimated_area_sqft': int(item['area']),
                        'roof_completed': True,
                        'roof_type': 'RCC Slab',
                        'confidence': 0.94,
                        'photo_url': photos_by_project[proj.id].image_ref,
                    }
                else:
                    ho_status = HandoverStatus.UNDER_CONSTRUCTION
                    elec = idx == 4
                    gas = False
                    water = idx in (4, 5)
                    drain = False
                    ben_at = eng_at = ho_date = None
                    ben_by = eng_by = None
                    rating = 4 if idx == 4 else None
                    elev = (
                        {
                            'is_single_storey': True,
                            'stories': 1,
                            'estimated_area_sqft': int(item['area']),
                            'roof_completed': idx <= 6,
                            'confidence': 0.89,
                        }
                        if idx <= 6
                        else {}
                    )

                ho, _ = Handover.objects.update_or_create(
                    project=proj,
                    defaults={
                        'handover_status': ho_status,
                        'handover_date': ho_date,
                        'occupant_count': 5 + (idx % 3),
                        'occupant_details': {
                            'family_head': item['owner_name'],
                            'satisfaction_rating': rating,
                            'front_elevation_ai': elev,
                        },
                        'electricity_connected': elec,
                        'gas_connected': gas,
                        'drainage_connected': drain,
                        'water_supply_connected': water,
                        'satisfaction_rating': rating,
                        'front_elevation_ai': elev,
                        'beneficiary_signed_at': ben_at,
                        'beneficiary_signed_by': ben_by,
                        'engineer_signed_at': eng_at,
                        'engineer_signed_by': eng_by,
                    },
                )
                if ho_status == HandoverStatus.HANDED_OVER:
                    HandoverService.generate_completion_certificate(proj, ho)

            # 9. Engineer Ratings & Material Rates
            for idx, (proj, _item, je, eng_user, owner_user) in enumerate(seeded_projects[:5], start=1):
                if not EngineerRating.objects.filter(project=proj, engineer=eng_user).exists():
                    EngineerRating.objects.create(
                        project=proj,
                        engineer=eng_user,
                        rated_by_user=owner_user,
                        rating=5 if idx <= 3 else 4,
                        comment=f'Prompt technical guidance by Engr. {je.name}.',
                    )

            rates_data = [
                ('Lahore', MaterialType.CEMENT, Decimal('1420.00'), 'Per 50kg Bag'),
                ('Lahore', MaterialType.STEEL, Decimal('262000.00'), 'Per Ton'),
                ('Sargodha', MaterialType.BRICKS, Decimal('16500.00'), 'Per 1000 Bricks'),
                ('Multan', MaterialType.SAND, Decimal('6800.00'), 'Per 100 Cu.Ft'),
                ('Rawalpindi', MaterialType.CRUSH, Decimal('14500.00'), 'Per 100 Cu.Ft'),
            ]
            eff_date = (now - timedelta(days=5)).date()
            for dist, mat, rate, unit in rates_data:
                MaterialRate.objects.update_or_create(
                    district=dist,
                    material=mat,
                    effective_from=eff_date,
                    defaults={
                        'rate': rate,
                        'unit': unit,
                        'updated_by': admin_user,
                    },
                )

            # 10. Notifications & AuditLogs (idempotent checks)
            demo_notifs = [
                (NotificationType.AI_VALIDATION_COMPLETE, 'AI Audit Cleared: ACAG-DEMO-004 (Compliant PPE)', 'YOLOv8 verified Worker, Helmet, and Safety-Vest with 0 hazards.', seeded_projects[3][0], NotificationPriority.LOW),
                (NotificationType.RECTIFICATION_ISSUED, 'HITL Rejected M6: ACAG-DEMO-007 (Spallation)', 'Rebar honeycombing flagged for immediate re-grout.', seeded_projects[6][0], NotificationPriority.HIGH),
                (NotificationType.HANDOVER_READY, 'Handover Ready: ACAG-DEMO-003 (Sargodha)', 'Beneficiary signed handover; awaiting field engineer countersignature.', seeded_projects[2][0], NotificationPriority.MEDIUM),
                (NotificationType.QUALITY_ISSUE, 'Critical Safety Incident: INC-DEMO-001 (Faisalabad)', 'Diagonal plaster cracks logged for inspection.', seeded_projects[4][0], NotificationPriority.HIGH),
            ]
            for n_type, title, body, proj, prio in demo_notifs:
                if not Notification.objects.filter(title=title, user=admin_user).exists():
                    Notification.objects.create(
                        user=admin_user,
                        type=n_type,
                        title=title,
                        body=body,
                        related_project=proj,
                        priority=prio,
                    )

            if not AuditLog.objects.filter(entity_type='seed_demo_data', user=admin_user).exists():
                AuditLog.objects.create(
                    user=admin_user,
                    action=AuditAction.CREATE,
                    entity_type='seed_demo_data',
                    entity_id=10,
                    after_json={'houses': 10, 'engineers': 10, 'ess_inspections': 8, 'handovers': 7},
                )

        self.stdout.write(
            self.style.SUCCESS(
                f'Demo data seeded idempotently! '
                f'(Sargodha spelling fixes: {sarkodha_fixed} | '
                f'Total Projects: {Project.objects.count()}, '
                f'Junior Engineers: {JuniorEngineer.objects.count()}, '
                f'Photos: {Photo.objects.count()}, '
                f'AIResults: {AIResult.objects.count()}, '
                f'ESSInspections: {ESSInspection.objects.count()}, '
                f'Incidents: {SafetyIncident.objects.count()}, '
                f'Reviews: {Review.objects.count()}, '
                f'Handovers: {Handover.objects.count()})'
            )
        )
