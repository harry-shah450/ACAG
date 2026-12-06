import base64
import binascii
import json
import logging
import os
import re
import threading
import time
from datetime import timedelta, timezone as dt_timezone

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.accounts.account_linking import (
    _eq_filter,
    _first_row,
    _supabase_request,
    get_mobile_supabase_credentials,
    normalize_email,
)
from apps.common.enums import (
    ComplianceStatus,
    HandoverStatus,
    HSECheckAnswer,
    HSECheckItem,
    MilestoneStatus,
    ProjectType,
    QualityGrade,
    UserRole,
)

logger = logging.getLogger(__name__)
User = get_user_model()

_SYNC_LOCK = threading.Lock()
_LAST_SYNC_MONO = 0.0

_GPS_RE = re.compile(
    r'(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*±\s*(\d+(?:\.\d+)?)m)?'
)
_VISIT_TAG_RE = re.compile(r'#?(\d+)')
_VISIT_NOTE_PREFIX_RE = re.compile(r'^\[Visit\s*#?(\d+)\]\s*', re.IGNORECASE)
_MACHINE_PREFIXES = (
    '[Checklist:',
    '[AI Defects:',
    '[AI Stage Audit:',
    '[AI PPE Advisory:',
    '[AI Payload:',
    '[HITL Override Reason:',
    '[GPS:',
    '[Visit:',
    '[Review Status:',
    '[Rectification:',
)


def reset_mobile_ingest_throttle():
    """Reset in-process sync cooldown (primarily for deterministic tests)."""
    global _LAST_SYNC_MONO
    with _SYNC_LOCK:
        _LAST_SYNC_MONO = 0.0


def build_mobile_media_url(image_ref, request=None):
    """Resolve `/projects/mobile-media/...` refs into an absolute URL for frontend <img> tags."""
    ref = (image_ref or '').strip()
    if not ref:
        return ''
    if not ref.startswith('/projects/mobile-media/'):
        return ref

    if request is not None:
        host = request.get_host()
        forwarded_proto = (request.META.get('HTTP_X_FORWARDED_PROTO') or '').split(',')[0].strip().lower()
        is_https = request.is_secure() or forwarded_proto == 'https' or host.endswith('.onrender.com')
        scheme = 'https' if is_https else request.scheme
        return f'{scheme}://{host}{ref}'

    base_url = (
        os.environ.get('RENDER_EXTERNAL_URL')
        or getattr(settings, 'BACKEND_URL', '')
        or ''
    ).strip().rstrip('/')
    if base_url and not (os.environ.get('RENDER') and 'localhost' in base_url):
        return f'{base_url}{ref}'
    return ref


def decode_mobile_image_bytes(raw_value):
    """Decode raw base64 or data-URI string into `(bytes, content_type)`."""
    text = (raw_value or '').strip()
    if not text:
        return None, None

    mime = None
    if text.startswith('data:') and ',' in text:
        header, text = text.split(',', 1)
        if ';base64' in header:
            mime_part = header[5:].split(';', 1)[0].strip()
            if mime_part.startswith('image/'):
                mime = mime_part

    try:
        raw_bytes = base64.b64decode(text, validate=False)
    except (binascii.Error, ValueError):
        return None, None

    if not raw_bytes:
        return None, None

    if not mime:
        if raw_bytes.startswith(b'\xff\xd8\xff'):
            mime = 'image/jpeg'
        elif raw_bytes.startswith(b'\x89PNG\r\n\x1a\n'):
            mime = 'image/png'
        elif raw_bytes.startswith(b'RIFF') and b'WEBP' in raw_bytes[:16]:
            mime = 'image/webp'
        elif raw_bytes.startswith(b'GIF8'):
            mime = 'image/gif'
        else:
            mime = 'image/jpeg'
    return raw_bytes, mime


def fetch_mobile_stage_media_bytes(stage_id, index=0):
    """Fetch and decode a stage photo from Supabase `module04_construction_stages`."""
    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key or not stage_id:
        return None, None

    try:
        rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/module04_construction_stages?id=eq.{_eq_filter(stage_id)}&select=id,image_base64,images_json&limit=1',
        )
        row = _first_row(rows)
        if not row:
            return None, None

        images_json = row.get('images_json')
        selected = None
        if isinstance(images_json, list) and images_json:
            if 0 <= index < len(images_json):
                selected = images_json[index]
        elif index == 0:
            selected = row.get('image_base64')

        if not selected and index == 0:
            selected = row.get('image_base64')

        return decode_mobile_image_bytes(selected)
    except Exception as exc:
        logger.warning('Failed to fetch mobile stage media %s[%s]: %s', stage_id, index, exc)
        return None, None


def fetch_mobile_project_image_bytes(image_id):
    """Fetch and decode a standalone photo from Supabase `project_images`."""
    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key or not image_id:
        return None, None

    try:
        rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/project_images?id=eq.{_eq_filter(image_id)}&select=id,image_base64,image_url&limit=1',
        )
        row = _first_row(rows)
        if not row:
            return None, None
        raw = row.get('image_base64') or row.get('image_url')
        return decode_mobile_image_bytes(raw)
    except Exception as exc:
        logger.warning('Failed to fetch mobile project image %s: %s', image_id, exc)
        return None, None


def fetch_mobile_complaint_media_bytes(complaint_id):
    """Fetch and decode a homeowner complaint photo from Supabase `complaints`."""
    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key or not complaint_id:
        return None, None

    try:
        rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/complaints?id=eq.{_eq_filter(complaint_id)}&select=id,photo_base64,photos_json&limit=1',
        )
        row = _first_row(rows)
        if not row:
            return None, None

        raw = row.get('photo_base64')
        if not raw and isinstance(row.get('photos_json'), list):
            for entry in row.get('photos_json') or []:
                if isinstance(entry, str) and entry.strip():
                    raw = entry
                    break
                if isinstance(entry, dict):
                    candidate = entry.get('base64') or entry.get('image_base64') or entry.get('url')
                    if isinstance(candidate, str) and candidate.strip():
                        raw = candidate
                        break
        return decode_mobile_image_bytes(raw)
    except Exception as exc:
        logger.warning('Failed to fetch mobile complaint media %s: %s', complaint_id, exc)
        return None, None


def _parse_iso_datetime(raw_value, fallback=None):
    if not raw_value:
        return fallback or timezone.now()
    parsed = parse_datetime(str(raw_value).strip())
    if parsed is None:
        return fallback or timezone.now()
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, dt_timezone.utc)
    return parsed


def parse_stage_audit_description(raw_desc):
    """Parse machine tags (`[AI Payload: ...]`, `[GPS: ...]`, `[Visit: ...]`) and human notes."""
    raw = (raw_desc or '').strip()
    note_lines = []
    ai_payload = None
    gps_coords = None
    visit_number = None
    checklist_summary = None
    ai_stage_audit = None
    ai_ppe_advisory = None
    override_reason = None

    for raw_line in raw.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith('[AI Payload:') and line.endswith(']'):
            raw_json = line[12:-1].strip()
            try:
                decoded = json.loads(raw_json)
                if isinstance(decoded, dict):
                    ai_payload = decoded
            except (TypeError, ValueError):
                pass
        elif line.startswith('[GPS:') and line.endswith(']'):
            inner = line[5:-1].strip()
            match = _GPS_RE.search(inner)
            if match:
                gps_coords = {
                    'latitude': float(match.group(1)),
                    'longitude': float(match.group(2)),
                    'accuracy_m': float(match.group(3)) if match.group(3) else 5.0,
                }
        elif line.startswith('[Visit:') and line.endswith(']'):
            inner = line[7:-1].strip()
            match = _VISIT_TAG_RE.search(inner)
            if match:
                visit_number = int(match.group(1))
        elif line.startswith('[Checklist:') and line.endswith(']'):
            checklist_summary = line[11:-1].strip()
        elif line.startswith('[AI Stage Audit:') and line.endswith(']'):
            ai_stage_audit = line[16:-1].strip()
        elif line.startswith('[AI PPE Advisory:') and line.endswith(']'):
            ai_ppe_advisory = line[17:-1].strip()
        elif line.startswith('[HITL Override Reason:') and line.endswith(']'):
            override_reason = line[22:-1].strip()
        elif any(line.startswith(prefix) and line.endswith(']') for prefix in _MACHINE_PREFIXES):
            continue
        else:
            note_lines.append(line)

    return {
        'notes': '\n'.join(note_lines).strip(),
        'ai_payload': ai_payload,
        'gps': gps_coords,
        'visit_number': visit_number,
        'checklist_summary': checklist_summary,
        'ai_stage_audit': ai_stage_audit,
        'ai_ppe_advisory': ai_ppe_advisory,
        'override_reason': override_reason,
    }


def _resolve_django_user_from_supabase(
    supabase_url,
    service_key,
    supabase_user_id,
    project,
    profile_cache,
):
    """Resolve a Django User from a Supabase profile UUID, falling back to project engineer/admin."""
    uid = (str(supabase_user_id or '')).strip()
    if uid and uid not in profile_cache:
        try:
            rows = _supabase_request(
                supabase_url,
                service_key,
                'GET',
                f'/rest/v1/profiles?id=eq.{_eq_filter(uid)}&select=id,email,full_name&limit=1',
            )
            profile_cache[uid] = _first_row(rows)
        except Exception:
            profile_cache[uid] = None

    profile = profile_cache.get(uid) if uid else None
    if profile and profile.get('email'):
        user = User.objects.filter(email__iexact=normalize_email(profile['email'])).first()
        if user:
            return user, profile.get('full_name') or ''

    if getattr(project, 'assigned_engineer', None):
        eng = project.assigned_engineer
        return eng, (eng.get_full_name() or eng.username)

    je = getattr(project, 'assigned_junior_engineer', None)
    if je and getattr(je, 'user', None):
        return je.user, je.name

    fallback_user = (
        User.objects.filter(Q(role=UserRole.ADMIN) | Q(is_superuser=True), is_active=True)
        .order_by('id')
        .first()
        or User.objects.order_by('id').first()
    )
    fallback_name = (profile or {}).get('full_name') or getattr(project, 'assigned_engineer_name', '') or ''
    return fallback_user, fallback_name


def _map_proposed_grade(raw_grade):
    clean = str(raw_grade or '').strip().upper()
    if clean in QualityGrade.values:
        return clean
    return QualityGrade.GOOD


def _build_photo_defects_payload(ai_payload, photo_index, total_photos):
    if not isinstance(ai_payload, dict) or not ai_payload:
        return {}

    payload = dict(ai_payload)
    per_photo_list = ai_payload.get('photos')
    if total_photos > 1 and isinstance(per_photo_list, list):
        matched_entry = next(
            (
                entry
                for entry in per_photo_list
                if isinstance(entry, dict) and entry.get('photo_index') == photo_index
            ),
            None,
        )
        if matched_entry is not None:
            payload['photos'] = [matched_entry]
            detections = matched_entry.get('detections') or []
            photo_hazards = []
            has_crack = any(
                isinstance(d, dict) and (d.get('class_id') == 0 or 'crack' in str(d.get('class_name', '')).lower())
                for d in detections
            )
            has_spall = any(
                isinstance(d, dict) and (d.get('class_id') == 1 or 'spall' in str(d.get('class_name', '')).lower())
                for d in detections
            )
            if has_spall:
                photo_hazards.append('Spallation')
            if has_crack:
                photo_hazards.append('Crack')
            if photo_index == 0:
                for h in ai_payload.get('hazards') or []:
                    if h not in ('Crack', 'Spallation') and h not in photo_hazards:
                        photo_hazards.append(h)
            else:
                payload.pop('ppe_detections', None)
            payload['hazards'] = photo_hazards
            payload['resolution_status'] = 'Pending Review' if photo_hazards else 'Resolved'
    return payload


def _extract_stage_image_sources(supabase_url, service_key, stage_row):
    """Fetch base64/image list for a single stage row only when needed."""
    stage_id = stage_row.get('id')
    if not stage_id:
        return []
    rows = _supabase_request(
        supabase_url,
        service_key,
        'GET',
        f'/rest/v1/module04_construction_stages?id=eq.{_eq_filter(stage_id)}&select=id,image_base64,images_json&limit=1',
    )
    full_row = _first_row(rows) or {}
    images_json = full_row.get('images_json')
    if isinstance(images_json, list) and images_json:
        return [img for img in images_json if isinstance(img, str) and img.strip()]
    primary = full_row.get('image_base64')
    if isinstance(primary, str) and primary.strip():
        return [primary]
    return []


def _format_visit_time_label(dt_val):
    local_dt = timezone.localtime(dt_val)
    return local_dt.strftime('%I:%M %p').lstrip('0') or '10:00 AM'


def _match_visit_for_stage(project, visit_number, captured_dt):
    from apps.projects.models import Visit

    if visit_number is not None:
        matched = (
            Visit.objects.filter(project=project)
            .filter(Q(visit_no=f'VST-{visit_number}') | Q(visit_no=f'Visit #{visit_number}'))
            .order_by('-visit_date')
            .first()
        )
        if matched:
            return matched

    window_start = captured_dt - timedelta(hours=12)
    window_end = captured_dt + timedelta(hours=12)
    return (
        Visit.objects.filter(project=project, visit_date__range=(window_start, window_end))
        .order_by('-visit_date')
        .first()
    )


def _ingest_project_visits(supabase_url, service_key, project, sb_proj, visit_rows, profile_cache, stats):
    from apps.projects.models import Visit

    progress_pct = float(sb_proj.get('progress_percent') or project.overall_progress_pct or 0.0)
    stage_label = (sb_proj.get('current_phase') or project.current_stage or 'Site Preparation').strip()

    for vrow in visit_rows:
        visited_dt = _parse_iso_datetime(vrow.get('visited_at') or vrow.get('created_at'))
        raw_notes = (vrow.get('notes') or '').strip()
        match = _VISIT_NOTE_PREFIX_RE.match(raw_notes)
        visit_num = int(match.group(1)) if match else None
        clean_notes = _VISIT_NOTE_PREFIX_RE.sub('', raw_notes).strip()

        existing_visit = Visit.objects.filter(project=project, visit_date=visited_dt).first()
        if existing_visit is not None:
            continue

        eng_user, eng_name = _resolve_django_user_from_supabase(
            supabase_url,
            service_key,
            vrow.get('engineer_id'),
            project,
            profile_cache,
        )
        visit_code = f'VST-{visit_num}' if visit_num is not None else f'VST-{project.visits.count() + 1}'
        trigger = (vrow.get('trigger_source') or 'image_upload').strip()
        visit_type = (
            'Site Photo / Inspection Visit'
            if trigger == 'image_upload'
            else trigger.replace('_', ' ').title()
        )

        Visit.objects.create(
            project=project,
            engineer=eng_user,
            assigned_junior_engineer=project.assigned_junior_engineer,
            assigned_engineer_name=eng_name or project.assigned_engineer_name or 'Field Engineer',
            visit_no=visit_code[:30],
            visit_type=visit_type[:100],
            stage=stage_label[:150],
            visit_date=visited_dt,
            visit_time=_format_visit_time_label(visited_dt),
            latitude=project.latitude,
            longitude=project.longitude,
            progress_pct_reported=progress_pct,
            engineer_remarks=clean_notes,
            status='Completed',
            admin_approved=False,
            reinspection_required=False,
        )
        stats['visits_created'] += 1

        visited_date = timezone.localtime(visited_dt).date()
        if not project.last_inspection_date or visited_date > project.last_inspection_date:
            project.last_inspection_date = visited_date
            project.save(update_fields=['last_inspection_date', 'updated_at'])


def _ingest_project_stages(supabase_url, service_key, project, stage_rows, profile_cache, stats):
    from apps.projects.models import MilestoneDefinition, Photo, ProjectMilestone
    from apps.projects.services import ProjectService
    from apps.review.models import AIResult

    completed_stage_windows = []
    stage_names_by_no = {}

    for srow in sorted(stage_rows, key=lambda r: int(r.get('stage_no') or 0)):
        stage_id = str(srow.get('id') or '').strip()
        try:
            stage_no = int(srow.get('stage_no') or 0)
        except (TypeError, ValueError):
            continue
        if not stage_id or not (1 <= stage_no <= 15):
            continue

        completed_dt = _parse_iso_datetime(srow.get('completed_at'))
        stage_name = (srow.get('stage_name') or '').strip()
        if stage_name:
            stage_names_by_no[stage_no] = stage_name
        completed_stage_windows.append((completed_dt, stage_name))

        parsed = parse_stage_audit_description(srow.get('description'))
        uploader, _ = _resolve_django_user_from_supabase(
            supabase_url,
            service_key,
            srow.get('completed_by'),
            project,
            profile_cache,
        )

        remark_parts = [parsed['notes']] if parsed['notes'] else []
        if parsed['override_reason']:
            remark_parts.append(f"Override reason: {parsed['override_reason']}")
        if parsed['ai_stage_audit']:
            remark_parts.append(f"Stage audit: {parsed['ai_stage_audit']}")
        remarks_text = ' | '.join(p for p in remark_parts if p).strip()

        milestone, _ = ProjectMilestone.objects.get_or_create(
            project=project,
            milestone_no=stage_no,
            defaults={'status': MilestoneStatus.PENDING},
        )
        ms_changed = False
        if milestone.status != MilestoneStatus.COMPLETED:
            milestone.status = MilestoneStatus.COMPLETED
            milestone.completed_date = completed_dt
            milestone.completed_by = uploader
            ms_changed = True
            stats['milestones_completed'] += 1
        elif milestone.completed_date != completed_dt:
            milestone.completed_date = completed_dt
            ms_changed = True

        if remarks_text and not milestone.remarks:
            milestone.remarks = remarks_text
            ms_changed = True

        if ms_changed:
            milestone.save()

        gps = parsed['gps'] or {
            'latitude': float(project.latitude or 31.5204),
            'longitude': float(project.longitude or 74.3587),
            'accuracy_m': 10.0,
        }

        matched_visit = _match_visit_for_stage(project, parsed['visit_number'], completed_dt)
        if matched_visit and parsed['gps']:
            # Backfill GPS onto Visit when it still holds project/default coords.
            if (
                abs(float(matched_visit.latitude) - float(project.latitude)) < 1e-6
                and abs(float(matched_visit.longitude) - float(project.longitude)) < 1e-6
            ):
                matched_visit.latitude = gps['latitude']
                matched_visit.longitude = gps['longitude']
                matched_visit.save(update_fields=['latitude', 'longitude'])

        ai_payload = parsed['ai_payload'] or {}
        stage_prefix = f'/projects/mobile-media/stage/{stage_id}/'
        existing_photos = {
            p.image_ref: p
            for p in Photo.objects.filter(
                project=project,
                milestone_no=stage_no,
                image_ref__startswith=stage_prefix,
            )
        }

        expected_photos = ai_payload.get('photos') if isinstance(ai_payload.get('photos'), list) else None
        if expected_photos:
            photo_count = len(expected_photos)
        elif existing_photos:
            photo_count = len(existing_photos)
        else:
            raw_imgs = _extract_stage_image_sources(supabase_url, service_key, srow)
            photo_count = max(1, len(raw_imgs))

        for idx in range(photo_count):
            image_ref = f'{stage_prefix}{idx}/'
            photo = existing_photos.get(image_ref)
            if photo is None:
                if uploader is None:
                    continue
                photo = Photo.objects.create(
                    project=project,
                    visit=matched_visit,
                    milestone_no=stage_no,
                    image_ref=image_ref,
                    latitude=gps['latitude'],
                    longitude=gps['longitude'],
                    gps_accuracy_m=gps['accuracy_m'],
                    captured_at=completed_dt,
                    uploaded_by=uploader,
                )
                stats['photos_created'] += 1

            if ai_payload:
                defects_json = _build_photo_defects_payload(ai_payload, idx, photo_count)
                stage_status = str(ai_payload.get('stage_status') or '').strip()
                duplicate_photo = None
                if stage_status == 'DUPLICATE_IMAGE_ALERT':
                    duplicate_photo = (
                        Photo.objects.filter(project=project)
                        .exclude(pk=photo.pk)
                        .order_by('-captured_at')
                        .first()
                    )

                existing_ai = AIResult.objects.filter(photo=photo).order_by('-processed_at').first()
                proposed_grade = _map_proposed_grade(ai_payload.get('proposed_grade'))
                stage_match_conf = float(ai_payload.get('stage_match_confidence') or 0.0)
                blur_score = float(ai_payload.get('blur_score') or 0.0)
                is_blurred = bool(ai_payload.get('is_blurred'))
                conf_score = float(ai_payload.get('confidence_score') or 0.0)
                model_ver = str(ai_payload.get('model_version') or 'v1.0')[:50]

                if existing_ai is None:
                    AIResult.objects.create(
                        photo=photo,
                        stage_match_confidence=stage_match_conf,
                        blur_score=blur_score,
                        is_blurred=is_blurred,
                        duplicate_of_photo=duplicate_photo,
                        defects_json=defects_json,
                        proposed_grade=proposed_grade,
                        confidence_score=conf_score,
                        model_version=model_ver,
                    )
                    stats['ai_results_synced'] += 1
                else:
                    # Preserve manual dashboard resolution if already resolved.
                    if (existing_ai.defects_json or {}).get('resolution_status') == 'Resolved':
                        defects_json['resolution_status'] = 'Resolved'
                        if 'resolved_by' in (existing_ai.defects_json or {}):
                            defects_json['resolved_by'] = existing_ai.defects_json['resolved_by']
                    existing_ai.stage_match_confidence = stage_match_conf
                    existing_ai.blur_score = blur_score
                    existing_ai.is_blurred = is_blurred
                    existing_ai.duplicate_of_photo = duplicate_photo
                    existing_ai.defects_json = defects_json
                    existing_ai.proposed_grade = proposed_grade
                    existing_ai.confidence_score = conf_score
                    existing_ai.model_version = model_ver
                    existing_ai.save()

    if stage_rows:
        progress_pct = ProjectService.calculate_progress(project)
        highest_completed = (
            ProjectMilestone.objects.filter(project=project, status=MilestoneStatus.COMPLETED)
            .order_by('-milestone_no')
            .first()
        )
        update_fields = []
        if highest_completed and highest_completed.milestone_no > (project.current_milestone_no or 0):
            project.current_milestone_no = highest_completed.milestone_no
            defn = MilestoneDefinition.objects.filter(milestone_no=highest_completed.milestone_no).first()
            if defn:
                project.current_stage = defn.name
            elif stage_names_by_no.get(highest_completed.milestone_no):
                project.current_stage = stage_names_by_no[highest_completed.milestone_no]
            update_fields.extend(['current_milestone_no', 'current_stage'])

        if progress_pct >= 100 and project.status != 'Completed':
            project.status = 'Completed'
            update_fields.append('status')
        elif progress_pct > 0 and (project.status or '').strip().lower() in ('', 'pending', 'registered', 'not started'):
            project.status = 'Under Construction'
            update_fields.append('status')

        if update_fields:
            update_fields.append('updated_at')
            project.save(update_fields=update_fields)

    return completed_stage_windows


def _ingest_standalone_project_images(
    supabase_url,
    service_key,
    project,
    image_rows,
    completed_stage_windows,
    profile_cache,
    stats,
):
    from apps.projects.models import Photo

    for img in image_rows:
        img_id = str(img.get('id') or '').strip()
        if not img_id:
            continue

        created_dt = _parse_iso_datetime(img.get('created_at'))
        caption = (img.get('caption') or '').strip()

        # Skip project_images rows that mirror a stage upload from saveConstructionStage.
        is_stage_mirror = any(
            stage_name
            and caption.startswith(f'{stage_name} —')
            and abs((created_dt - stage_dt).total_seconds()) <= 45
            for stage_dt, stage_name in completed_stage_windows
        )
        if is_stage_mirror:
            continue

        raw_url = (img.get('image_url') or '').strip()
        if raw_url.startswith('http://') or raw_url.startswith('https://'):
            image_ref = raw_url[:500]
        else:
            image_ref = f'/projects/mobile-media/image/{img_id}/'

        if Photo.objects.filter(project=project, image_ref=image_ref).exists():
            continue

        uploader, _ = _resolve_django_user_from_supabase(
            supabase_url,
            service_key,
            img.get('uploaded_by'),
            project,
            profile_cache,
        )
        if uploader is None:
            continue

        milestone_no = max(1, min(15, int(project.current_milestone_no or 1)))
        matched_visit = _match_visit_for_stage(project, None, created_dt)
        Photo.objects.create(
            project=project,
            visit=matched_visit,
            milestone_no=milestone_no,
            image_ref=image_ref,
            latitude=float(project.latitude or 31.5204),
            longitude=float(project.longitude or 74.3587),
            gps_accuracy_m=10.0,
            captured_at=created_dt,
            uploaded_by=uploader,
        )
        stats['photos_created'] += 1


_HOUSE_TYPE_MAP = {
    'VACANT_PLOT': ProjectType.VACANT_PLOT,
    'VACANT PLOT': ProjectType.VACANT_PLOT,
    'EMPTY_PLOT': ProjectType.VACANT_PLOT,
    'EMPTY PLOT': ProjectType.VACANT_PLOT,
    'UNDER_CONSTRUCTION': ProjectType.UNDER_CONSTRUCTION,
    'UNDER CONSTRUCTION': ProjectType.UNDER_CONSTRUCTION,
    'COMPLETED_HOME': ProjectType.COMPLETED_HOME,
    'COMPLETED HOME': ProjectType.COMPLETED_HOME,
    'COMPLETED': ProjectType.COMPLETED_HOME,
}

_CHECKLIST_ITEM_META = (
    (
        1,
        'HSE',
        HSECheckItem.PPE_WORN,
        'Site team wears mandatory PPE (helmets, safety shoes, gloves)',
        'Issue mandatory safety helmets, footwear, and protective gear on site.',
        ('ppe', 'helmet', 'safety boots'),
    ),
    (
        2,
        'HSE',
        HSECheckItem.DUST_MASKS_USED,
        'Dust masks are worn during cement mixing and dusty work',
        'Provide dust masks/respirators during cement mixing and cutting work.',
        ('dust mask',),
    ),
    (
        3,
        'HSE',
        HSECheckItem.DRINKING_WATER_AVAILABLE,
        'Clean and adequate drinking water is available on site',
        'Arrange clean, covered drinking water supply at the construction site.',
        ('drinking water',),
    ),
    (
        4,
        'HSE',
        HSECheckItem.NO_CHILD_LABOUR,
        'Zero child labour on site (no underage workers employed)',
        'Zero tolerance: Immediately remove any underage person from active work areas.',
        ('child labour', 'child labor'),
    ),
    (
        5,
        'HSE',
        HSECheckItem.NO_INJURIES,
        'No worker injuries reported (or any injury logged and treated)',
        'Provide immediate first aid, log the incident, and remove the site hazard.',
        ('injur',),
    ),
    (
        6,
        'HSE',
        HSECheckItem.DEBRIS_DISPOSED_PROPERLY,
        'Construction debris cleared and walkways unobstructed',
        'Clear loose debris, nails, and stacked materials from site walkways.',
        ('debris',),
    ),
    (
        7,
        'ESS',
        'trees_requiring_permission',
        'No protected trees damaged or cut on or around site',
        'Protect existing trees and obtain forestry clearance before any trimming.',
        ('tree',),
    ),
    (
        8,
        'ESS',
        'near_settlements',
        'Safe settlement clearance maintained from neighbouring houses',
        'Maintain safe setback and prevent structural disturbance to adjacent homes.',
        ('settlement', 'neighbour', 'neighbor'),
    ),
    (
        9,
        'ESS',
        'near_drainage_nullah',
        'Site kept clear of drainage channels, nullahs, and waterways',
        'Remove soil, cement, and waste away from nearby drains and nullahs.',
        ('drainage', 'nullah'),
    ),
    (
        10,
        'ESS',
        'blocks_right_of_way',
        'Public right-of-way, streets, and community access remain clear',
        'Clear sand, bricks, and construction materials blocking public streets.',
        ('right-of-way', 'right of way'),
    ),
)


def _safe_supabase_list(supabase_url, service_key, path):
    try:
        res = _supabase_request(supabase_url, service_key, 'GET', path)
        return res if isinstance(res, list) else []
    except Exception:
        return []


def _ingest_house_type(project, sb_proj, stats):
    """D: Sync updated project_type from Supabase `projects` into Django `Project`."""
    raw_type = (sb_proj.get('project_type') or '').strip().upper()
    mapped = _HOUSE_TYPE_MAP.get(raw_type)
    if mapped and mapped != project.project_type:
        project.project_type = mapped
        project.save(update_fields=['project_type', 'updated_at'])
        stats['projects_updated'] += 1


def _match_checklist_answer(checklist_answers, keywords):
    for q_text, val in checklist_answers.items():
        q_low = str(q_text or '').lower()
        if any(kw in q_low for kw in keywords):
            if val is True:
                return 'YES'
            if val is False:
                return 'NO'
            return 'NA'
    return None


def _ingest_compliance_and_handover(
    supabase_url,
    service_key,
    project,
    doc_rows,
    feedback_rows,
    profile_cache,
    stats,
):
    """
    E & F: Ingest 10-point HSE/ESS checklist, handover utilities, front-elevation AI,
    and homeowner rating from Supabase `project_documents` (`completion_cert` /
    `module05_handover_v1`) and `owner_feedback`.
    """
    from apps.compliance.models import ESSCheck, ESSInspection, HSECheck
    from apps.handover.models import Handover
    from apps.projects.models import Visit

    handover_payload = None
    doc_row = None
    for row in doc_rows:
        files = row.get('files_json')
        if isinstance(files, list):
            for item in files:
                if isinstance(item, dict) and item.get('kind') == 'module05_handover_v1':
                    handover_payload = item
                    doc_row = row
                    break
        if handover_payload is not None:
            break

    # E: 10-Point HSE/ESS Checklist -> ESSInspection + HSECheck/ESSCheck
    checklist_answers = (handover_payload or {}).get('checklist_answers')
    if isinstance(checklist_answers, dict) and checklist_answers:
        answers_map = {}
        rejected_items = []
        hse_answers = {}
        ess_adverse = {}

        for item_id, category, key_name, text, corrective, keywords in _CHECKLIST_ITEM_META:
            ans = _match_checklist_answer(checklist_answers, keywords)
            if ans is None:
                continue
            answers_map[str(item_id)] = ans
            if ans == 'NO':
                rejected_items.append({
                    'id': item_id,
                    'text': text,
                    'correctiveAction': corrective,
                })
            if category == 'HSE':
                hse_answers[key_name] = ans
            else:
                ess_adverse[key_name] = (ans == 'NO')

        if answers_map:
            yes_cnt = sum(1 for v in answers_map.values() if v == 'YES')
            no_cnt = sum(1 for v in answers_map.values() if v == 'NO')
            na_cnt = sum(1 for v in answers_map.values() if v == 'NA')
            applicable = yes_cnt + no_cnt
            score = round((yes_cnt / applicable) * 100) if applicable > 0 else 100
            ins_status = 'DEFECTS_REPORTED' if no_cnt > 0 else 'CLEARED'
            has_ess_risk = any(ess_adverse.values()) or bool((handover_payload or {}).get('ess_site_risk_flag'))

            eng_user, eng_name = _resolve_django_user_from_supabase(
                supabase_url,
                service_key,
                (doc_row or {}).get('uploaded_by'),
                project,
                profile_cache,
            )
            ins_dt = _parse_iso_datetime(
                (handover_payload or {}).get('updated_at') or (doc_row or {}).get('updated_at')
            )

            existing_ins = ESSInspection.objects.filter(project=project).first()
            if existing_ins is None:
                last_ins = ESSInspection.objects.order_by('-id').first()
                next_num = (last_ins.id + 1) if last_ins else 1
                code = f'ESS-{str(next_num).zfill(4)}'
                while ESSInspection.objects.filter(inspection_code=code).exists():
                    next_num += 1
                    code = f'ESS-{str(next_num).zfill(4)}'
                ESSInspection.objects.create(
                    inspection_code=code,
                    project=project,
                    engineer_name=eng_name or project.assigned_engineer_name or 'Field Engineer',
                    stage=project.current_stage or 'Finishing',
                    inspection_date=timezone.localtime(ins_dt).date(),
                    answers_json=answers_map,
                    yes_count=yes_cnt,
                    no_count=no_cnt,
                    na_count=na_cnt,
                    score=score,
                    status=ins_status,
                    rejected_items_json=rejected_items,
                    general_remarks=(doc_row or {}).get('notes') or 'Synced from ACAG Mobile App (Module 05).',
                    submitted_by=eng_user,
                )
                stats['compliance_synced'] += 1
            else:
                existing_ins.answers_json = answers_map
                existing_ins.yes_count = yes_cnt
                existing_ins.no_count = no_cnt
                existing_ins.na_count = na_cnt
                existing_ins.score = score
                existing_ins.status = ins_status
                existing_ins.rejected_items_json = rejected_items
                existing_ins.save(
                    update_fields=[
                        'answers_json',
                        'yes_count',
                        'no_count',
                        'na_count',
                        'score',
                        'status',
                        'rejected_items_json',
                    ]
                )

            # Also keep Visit-level HSECheck/ESSCheck in sync for ComplianceService & Certificate PDF
            latest_visit = project.visits.order_by('-created_at', '-visit_date').first()
            if latest_visit is None:
                latest_visit = Visit.objects.create(
                    project=project,
                    engineer=eng_user,
                    assigned_junior_engineer=project.assigned_junior_engineer,
                    assigned_engineer_name=eng_name or project.assigned_engineer_name or 'Field Engineer',
                    visit_no=f'VST-{project.visits.count() + 1}',
                    visit_type='HSE / ESS Compliance Check',
                    stage=project.current_stage or 'Finishing',
                    visit_date=ins_dt,
                    visit_time=_format_visit_time_label(ins_dt),
                    latitude=project.latitude,
                    longitude=project.longitude,
                    progress_pct_reported=project.overall_progress_pct,
                    engineer_remarks='Synced from ACAG Mobile App.',
                    status='Completed',
                )

            ans_enum_map = {
                'YES': HSECheckAnswer.YES,
                'NO': HSECheckAnswer.NO,
                'NA': HSECheckAnswer.NA,
            }
            for item_key, ans in hse_answers.items():
                HSECheck.objects.update_or_create(
                    visit=latest_visit,
                    item_key=item_key,
                    defaults={'answer': ans_enum_map.get(ans, HSECheckAnswer.NA)},
                )
            if ess_adverse:
                ESSCheck.objects.update_or_create(
                    visit=latest_visit,
                    defaults={
                        'trees_requiring_permission': bool(ess_adverse.get('trees_requiring_permission')),
                        'near_settlements': bool(ess_adverse.get('near_settlements')),
                        'near_drainage_nullah': bool(ess_adverse.get('near_drainage_nullah')),
                        'blocks_right_of_way': bool(ess_adverse.get('blocks_right_of_way')),
                    },
                )

            project.environment_status = (
                ComplianceStatus.PENDING if no_cnt > 0 else ComplianceStatus.COMPLETED
            )
            project.site_risk_flag = bool(has_ess_risk)
            project.save(update_fields=['environment_status', 'site_risk_flag', 'updated_at'])

    # F: Handover utilities, front elevation AI, and satisfaction rating
    latest_fb_rating = None
    for fb in feedback_rows:
        r_val = fb.get('rating')
        if r_val is not None:
            try:
                r_int = int(r_val)
                if 1 <= r_int <= 5:
                    latest_fb_rating = r_int
                    break
            except (TypeError, ValueError):
                pass

    if handover_payload is not None or latest_fb_rating is not None:
        handover, _ = Handover.objects.get_or_create(project=project)
        changed = False

        if handover_payload is not None:
            if handover_payload.get('utilities_connected') is True:
                if not (
                    handover.electricity_connected
                    or handover.gas_connected
                    or handover.drainage_connected
                    or handover.water_supply_connected
                ):
                    handover.electricity_connected = True
                    handover.gas_connected = True
                    handover.drainage_connected = True
                    handover.water_supply_connected = True
                    changed = True

            elev_status = (handover_payload.get('front_elevation_status') or '').strip()
            elev_summary = (handover_payload.get('front_elevation_summary') or '').strip()
            elev_checks = handover_payload.get('front_elevation_checks') or []
            if elev_status or elev_summary or elev_checks:
                status_low = elev_status.lower()
                summary_low = elev_summary.lower()
                is_single = (
                    'non_compliant' not in status_low
                    and 'multi' not in summary_low
                    and 'two' not in summary_low
                )
                roof_ok = (
                    'verified' in status_low
                    or 'pass' in status_low
                    or 'compliant' in status_low
                )
                handover.front_elevation_ai = {
                    'status': elev_status,
                    'summary': elev_summary,
                    'checks': elev_checks if isinstance(elev_checks, list) else [],
                    'is_single_storey': is_single,
                    'estimated_area_sqft': float(project.covered_area_sqft or 800),
                    'roof_completed': roof_ok,
                }
                changed = True

            sat_score = handover_payload.get('satisfaction_score')
            try:
                sat_int = int(sat_score) if sat_score is not None else 0
            except (TypeError, ValueError):
                sat_int = 0
            if 1 <= sat_int <= 5 and handover.satisfaction_rating != sat_int:
                handover.satisfaction_rating = sat_int
                changed = True

            if (
                (handover_payload.get('certificate_issued') or (doc_row or {}).get('status') in ('submitted', 'approved'))
                and handover.handover_status == HandoverStatus.UNDER_CONSTRUCTION
            ):
                handover.handover_status = HandoverStatus.PENDING_HANDOVER
                changed = True

        if latest_fb_rating is not None and handover.satisfaction_rating is None:
            handover.satisfaction_rating = latest_fb_rating
            changed = True

        if changed:
            handover.save()
            stats['handovers_synced'] += 1


def _ingest_plans_status(project, completed_module_nos, stats):
    """Mark `plans_status = COMPLETED` once mobile Module 01 & Module 02 are completed."""
    if 1 in completed_module_nos and 2 in completed_module_nos:
        if project.plans_status != ComplianceStatus.COMPLETED:
            project.plans_status = ComplianceStatus.COMPLETED
            project.save(update_fields=['plans_status', 'updated_at'])
            stats['projects_updated'] += 1


_COMPLAINT_PRIORITY_MAP = {
    'critical': 'Critical',
    'urgent': 'Critical',
    'high': 'High',
    'medium': 'Medium',
    'normal': 'Medium',
    'low': 'Low',
}


def complaint_incident_code(complaint_id):
    """Build deterministic <=30-char SafetyIncident code from a Supabase complaint UUID."""
    compact = str(complaint_id or '').replace('-', '').strip().upper()
    return f'CMP-{compact[:26]}'


def _ingest_project_complaints(project, complaint_rows, stats):
    """Ingest homeowner `complaints` from mobile Supabase into Django `SafetyIncident`."""
    if not complaint_rows:
        return

    from apps.common.enums import NotificationPriority, NotificationType
    from apps.common.views import create_portal_notification
    from apps.compliance.models import SafetyIncident

    recompute_safety = False
    for row in complaint_rows:
        cid = str(row.get('id') or '').strip()
        if not cid:
            continue

        code = complaint_incident_code(cid)
        cat_raw = str(row.get('category') or 'General').strip() or 'General'
        cat_label = cat_raw.replace('_', ' ').strip().title()
        issue_type = f'Owner Complaint — {cat_label}'[:255]

        priority_raw = str(row.get('priority') or 'medium').strip().lower()
        severity = _COMPLAINT_PRIORITY_MAP.get(priority_raw, 'Medium')

        desc = str(row.get('description') or '').strip()
        loc = str(row.get('location_text') or '').strip()
        if loc and f'Location: {loc}' not in desc:
            desc = f'{desc} (Location: {loc})'.strip() if desc else f'Location: {loc}'

        has_photo = bool((row.get('photo_base64') or '').strip())
        if not has_photo and isinstance(row.get('photos_json'), list):
            has_photo = any(bool(entry) for entry in row.get('photos_json') or [])
        photo_ref = f'/projects/mobile-media/complaint/{cid}/' if has_photo else ''

        sb_status = str(row.get('status') or 'submitted').strip().lower()
        is_resolved = sb_status in ('resolved', 'closed')
        resp_text = str(row.get('response_text') or '').strip()
        resolved_at = (
            _parse_iso_datetime(row.get('responded_at') or row.get('updated_at'))
            if is_resolved
            else None
        )

        existing = SafetyIncident.objects.filter(incident_code=code).first()
        if existing is None:
            inc = SafetyIncident.objects.create(
                incident_code=code,
                project=project,
                issue_type=issue_type,
                severity=severity,
                status='Resolved' if is_resolved else 'Open',
                assigned_engineer_name=project.assigned_engineer_name or '',
                description=desc,
                resolution_notes=resp_text if is_resolved else '',
                photo_path=photo_ref,
                resolved_at=resolved_at,
            )
            if row.get('created_at'):
                created_dt = _parse_iso_datetime(row.get('created_at'))
                SafetyIncident.objects.filter(pk=inc.pk).update(reported_date=created_dt.date())

            stats['complaints_synced'] += 1
            if not is_resolved:
                recompute_safety = True
                create_portal_notification(
                    notif_type=NotificationType.QUALITY_ISSUE,
                    title=f'Homeowner Complaint ({severity}): {project.case_id}',
                    body=f'{issue_type} — {desc or "Requires site follow-up."}',
                    project=project,
                    priority=NotificationPriority.HIGH if severity in ('Critical', 'High') else NotificationPriority.MEDIUM,
                )
            continue

        # Update existing ingested record idempotently without overriding Django's Resolved state
        changed_fields = []
        if photo_ref and existing.photo_path != photo_ref:
            existing.photo_path = photo_ref
            changed_fields.append('photo_path')
        if is_resolved and existing.status != 'Resolved':
            existing.status = 'Resolved'
            existing.resolution_notes = resp_text or existing.resolution_notes or 'Resolved via mobile app.'
            existing.resolved_at = resolved_at or timezone.now()
            changed_fields.extend(['status', 'resolution_notes', 'resolved_at'])
            recompute_safety = True

        if changed_fields:
            existing.save(update_fields=changed_fields)
            stats['complaints_synced'] += 1

    if recompute_safety:
        open_qs = SafetyIncident.objects.filter(project=project, status='Open')
        open_cnt = open_qs.count()
        project.open_safety_issues = open_cnt
        if open_cnt == 0:
            project.safety_status = 'Safe'
        elif open_qs.filter(severity='Critical').exists():
            project.safety_status = 'Critical'
        else:
            project.safety_status = 'Alert'
        project.save(update_fields=['open_safety_issues', 'safety_status', 'updated_at'])
        stats['projects_updated'] += 1


def sync_mobile_supabase_ingest(*, project_case_id=None):
    """
    Pull mobile app submissions (visits, completed stages, photos, AI payloads,
    house type, HSE/ESS compliance, handover & ratings) from Supabase into Django.
    Idempotent and safe when mobile Supabase is unconfigured.
    """
    from apps.projects.models import Project

    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    stats = {
        'projects_matched': 0,
        'projects_updated': 0,
        'visits_created': 0,
        'milestones_completed': 0,
        'photos_created': 0,
        'ai_results_synced': 0,
        'compliance_synced': 0,
        'handovers_synced': 0,
        'complaints_synced': 0,
    }

    try:
        proj_query = (
            '/rest/v1/projects?select=id,project_code,status,current_phase,progress_percent,project_type,assigned_engineer_id'
        )
        if project_case_id:
            proj_query += f'&project_code=eq.{_eq_filter(project_case_id)}&limit=1'

        sb_projects = _supabase_request(supabase_url, service_key, 'GET', proj_query) or []
        if not isinstance(sb_projects, list) or not sb_projects:
            return stats

        sb_by_uuid = {}
        django_by_uuid = {}
        for sb_proj in sb_projects:
            code = (sb_proj.get('project_code') or '').strip()
            pid = str(sb_proj.get('id') or '').strip()
            if not code or not pid:
                continue
            dj_proj = (
                Project.objects.select_related('assigned_engineer', 'assigned_junior_engineer', 'assigned_junior_engineer__user')
                .filter(case_id__iexact=code)
                .first()
            )
            if dj_proj is None:
                continue
            sb_by_uuid[pid] = sb_proj
            django_by_uuid[pid] = dj_proj
            stats['projects_matched'] += 1

        if not django_by_uuid:
            return stats

        uuid_filter = ','.join(django_by_uuid.keys())
        visit_rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/engineer_visits?project_id=in.({uuid_filter})'
            '&select=id,project_id,engineer_id,visited_at,next_visit_at,trigger_source,notes,created_at'
            '&order=visited_at.asc',
        ) or []
        stage_rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/module04_construction_stages?project_id=in.({uuid_filter})'
            '&select=id,project_id,stage_no,stage_name,description,completed_at,completed_by'
            '&order=stage_no.asc',
        ) or []
        image_rows = _supabase_request(
            supabase_url,
            service_key,
            'GET',
            f'/rest/v1/project_images?project_id=in.({uuid_filter})'
            '&select=id,project_id,image_url,caption,uploaded_by,created_at'
            '&order=created_at.asc',
        ) or []
        doc_rows = _safe_supabase_list(
            supabase_url,
            service_key,
            f'/rest/v1/project_documents?project_id=in.({uuid_filter})'
            '&doc_type=eq.completion_cert'
            '&select=id,project_id,status,notes,files_json,uploaded_by,created_at,updated_at'
            '&order=updated_at.desc',
        )
        feedback_rows = _safe_supabase_list(
            supabase_url,
            service_key,
            f'/rest/v1/owner_feedback?project_id=in.({uuid_filter})'
            '&select=id,project_id,rating,category,comments,created_at'
            '&order=created_at.desc',
        )
        module_rows = _safe_supabase_list(
            supabase_url,
            service_key,
            f'/rest/v1/project_modules?project_id=in.({uuid_filter})'
            '&is_completed=eq.true&select=project_id,module_no',
        )
        complaint_rows = _safe_supabase_list(
            supabase_url,
            service_key,
            f'/rest/v1/complaints?project_id=in.({uuid_filter})'
            '&select=id,project_id,raised_by,category,description,location_text,priority,status,response_text,responded_at,photo_base64,photos_json,created_at,updated_at'
            '&order=created_at.asc',
        )

        visits_by_proj = {}
        for row in visit_rows if isinstance(visit_rows, list) else []:
            visits_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        stages_by_proj = {}
        for row in stage_rows if isinstance(stage_rows, list) else []:
            stages_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        images_by_proj = {}
        for row in image_rows if isinstance(image_rows, list) else []:
            images_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        docs_by_proj = {}
        for row in doc_rows:
            docs_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        feedback_by_proj = {}
        for row in feedback_rows:
            feedback_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        modules_by_proj = {}
        for row in module_rows:
            pid_key = str(row.get('project_id') or '')
            try:
                m_no = int(row.get('module_no') or 0)
            except (TypeError, ValueError):
                m_no = 0
            if m_no > 0:
                modules_by_proj.setdefault(pid_key, set()).add(m_no)

        complaints_by_proj = {}
        for row in complaint_rows:
            complaints_by_proj.setdefault(str(row.get('project_id') or ''), []).append(row)

        profile_cache = {}
        for pid, dj_proj in django_by_uuid.items():
            sb_proj = sb_by_uuid[pid]
            _ingest_house_type(dj_proj, sb_proj, stats)
            _ingest_plans_status(dj_proj, modules_by_proj.get(pid, set()), stats)
            _ingest_project_visits(
                supabase_url,
                service_key,
                dj_proj,
                sb_proj,
                visits_by_proj.get(pid, []),
                profile_cache,
                stats,
            )
            windows = _ingest_project_stages(
                supabase_url,
                service_key,
                dj_proj,
                stages_by_proj.get(pid, []),
                profile_cache,
                stats,
            )
            _ingest_standalone_project_images(
                supabase_url,
                service_key,
                dj_proj,
                images_by_proj.get(pid, []),
                windows,
                profile_cache,
                stats,
            )
            _ingest_compliance_and_handover(
                supabase_url,
                service_key,
                dj_proj,
                docs_by_proj.get(pid, []),
                feedback_by_proj.get(pid, []),
                profile_cache,
                stats,
            )
            _ingest_project_complaints(
                dj_proj,
                complaints_by_proj.get(pid, []),
                stats,
            )

        return stats
    except Exception as exc:
        logger.warning('Mobile Supabase ingest skipped/failed cleanly: %s', exc)
        return None


def maybe_sync_mobile_ingest(*, cooldown_seconds=15):
    """
    Run `sync_mobile_supabase_ingest` at most once per `cooldown_seconds` across
    concurrent dashboard requests. Returns immediately when Supabase is unconfigured.
    """
    global _LAST_SYNC_MONO
    supabase_url, service_key = get_mobile_supabase_credentials()
    if not supabase_url or not service_key:
        return None

    now_mono = time.monotonic()
    if now_mono - _LAST_SYNC_MONO < cooldown_seconds:
        return None

    if not _SYNC_LOCK.acquire(blocking=False):
        return None
    try:
        if time.monotonic() - _LAST_SYNC_MONO < cooldown_seconds:
            return None
        result = sync_mobile_supabase_ingest()
        _LAST_SYNC_MONO = time.monotonic()
        return result
    finally:
        _SYNC_LOCK.release()
