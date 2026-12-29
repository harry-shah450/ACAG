import csv
import io
import re

from apps.accounts.models import JuniorEngineer, User
from apps.common.enums import ComplianceStatus, UserRole
from apps.projects.models import Project

TEMPLATE_COLUMNS = [
    'House ID & Type',
    'Owner Info',
    'Location',
    'Assigned Engineer',
    'Milestone Progress',
    'Compliance (P/E/Q)',
    'Status',
    'Actions',
]

TEMPLATE_SAMPLE_ROWS = [
    [
        'ACAG-000101 | Under Construction',
        'Muhammad Tariq | 35202-7654321-3 | 0300-1234567',
        'Lahore | Lahore • Lahore City | House 12, Street 4, Gulshan Ravi',
        'Engr. Bilal Raza',
        'Foundation (0%)',
        'P:Pending / E:Pending / Q:Pending',
        'Pending',
        'View',
    ],
    [
        'Vacant Plot',
        'Fatima Bibi | 38403-1234567-8 | 0321-9876543',
        'Sargodha | Sargodha • Sargodha | Chak 42-SB, Sargodha Road',
        'Engr. Ayesha Malik',
        'Foundation (0%)',
        'P:Pending / E:Pending / Q:Pending',
        'Pending',
        'View',
    ],
]

ALLOWED_IMPORT_KEYS = {
    'houseidtype',
    'ownerinfo',
    'location',
    'assignedengineer',
    'milestoneprogress',
    'compliancepeq',
    'status',
    'actions',
}

PUNJAB_DISTRICT_META = {
    'Attock': ('Rawalpindi', 33.7680, 72.3607),
    'Chakwal': ('Rawalpindi', 32.9328, 72.8630),
    'Jhelum': ('Rawalpindi', 32.9425, 73.7257),
    'Murree': ('Rawalpindi', 33.9070, 73.3943),
    'Rawalpindi': ('Rawalpindi', 33.5651, 73.0169),
    'Talagang': ('Rawalpindi', 32.9277, 72.4158),
    'Bhakkar': ('Sargodha', 31.6252, 71.0657),
    'Khushab': ('Sargodha', 32.2967, 72.3525),
    'Mianwali': ('Sargodha', 32.5839, 71.5370),
    'Sargodha': ('Sargodha', 32.0836, 72.6711),
    'Gujranwala': ('Gujranwala', 32.1877, 74.1945),
    'Narowal': ('Gujranwala', 32.1020, 74.8730),
    'Sialkot': ('Gujranwala', 32.4945, 74.5229),
    'Gujrat': ('Gujrat', 32.5731, 74.0750),
    'Hafizabad': ('Gujrat', 32.0709, 73.6880),
    'Mandi Bahauddin': ('Gujrat', 32.5870, 73.4912),
    'Wazirabad': ('Gujrat', 32.4432, 74.1200),
    'Chiniot': ('Faisalabad', 31.7200, 72.9789),
    'Faisalabad': ('Faisalabad', 31.4504, 73.1350),
    'Jhang': ('Faisalabad', 31.2781, 72.3317),
    'Toba Tek Singh': ('Faisalabad', 30.9743, 72.4827),
    'Kasur': ('Lahore', 31.1179, 74.4461),
    'Lahore': ('Lahore', 31.5204, 74.3587),
    'Nankana Sahib': ('Lahore', 31.4492, 73.7125),
    'Sheikhupura': ('Lahore', 31.7131, 73.9783),
    'Okara': ('Sahiwal', 30.8080, 73.4458),
    'Pakpattan': ('Sahiwal', 30.3431, 73.3894),
    'Sahiwal': ('Sahiwal', 30.6682, 73.1114),
    'Khanewal': ('Multan', 30.3017, 71.9321),
    'Lodhran': ('Multan', 29.5383, 71.6321),
    'Multan': ('Multan', 30.1575, 71.5249),
    'Vehari': ('Multan', 30.0419, 72.3528),
    'Dera Ghazi Khan': ('D.G. Khan', 30.0489, 70.6455),
    'Jampur': ('D.G. Khan', 29.6424, 70.5951),
    'Kot Addu': ('D.G. Khan', 30.4685, 70.9670),
    'Layyah': ('D.G. Khan', 30.9693, 70.9428),
    'Muzaffargarh': ('D.G. Khan', 30.0744, 71.1847),
    'Rajanpur': ('D.G. Khan', 29.1035, 70.3297),
    'Taunsa': ('D.G. Khan', 30.7036, 70.6505),
    'Bahawalnagar': ('Bahawalpur', 29.9987, 73.2536),
    'Bahawalpur': ('Bahawalpur', 29.3544, 71.6911),
    'Rahim Yar Khan': ('Bahawalpur', 28.4212, 70.2989),
}

PUNJAB_DIVISIONS_LIST = [
    'Rawalpindi',
    'Sargodha',
    'Gujranwala',
    'Gujrat',
    'Faisalabad',
    'Lahore',
    'Sahiwal',
    'Multan',
    'D.G. Khan',
    'Bahawalpur',
]


def normalize_col_key(col_name):
    return re.sub(r'[^a-z0-9]', '', str(col_name or '').lower())


MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024  # 10 MB


def _sanitize_import_cell(value):
    text = '' if value is None else str(value).strip()
    if not text:
        return ''
    # Neutralize dangerous spreadsheet formula injection (=, @, tab/CR) while preserving +92 phone numbers.
    if text[0] in ('=', '@', '\t', '\r'):
        text = text.lstrip('=@\t\r').strip()
    elif text[0] == '+' and not re.match(r'^\+\d[\d\s-]{6,}$', text):
        text = text.lstrip('+').strip()
    return text


def read_uploaded_rows(uploaded_file=None, json_rows=None):
    """Read raw row dicts from CSV, XLSX/XLS, or JSON and nullify non-template columns."""
    raw_rows = []
    source_headers = []

    if uploaded_file is not None:
        file_size = getattr(uploaded_file, 'size', None)
        if file_size is not None and int(file_size) > MAX_IMPORT_FILE_BYTES:
            raise ValueError('Uploaded file exceeds the 10 MB security limit.')
        file_name = (uploaded_file.name or '').lower()
        if file_name.endswith('.csv'):
            raw_bytes = uploaded_file.read(MAX_IMPORT_FILE_BYTES + 1)
            if len(raw_bytes) > MAX_IMPORT_FILE_BYTES:
                raise ValueError('Uploaded CSV file exceeds the 10 MB security limit.')
            if b'\x00' in raw_bytes[:4096]:
                raise ValueError('Invalid CSV content: binary null bytes detected.')
            content = raw_bytes.decode('utf-8-sig', errors='replace')
            uploaded_file.seek(0)
            reader = csv.DictReader(io.StringIO(content))
            source_headers = [h for h in (reader.fieldnames or []) if h is not None]
            for row in reader:
                if any(str(v or '').strip() for v in row.values()):
                    raw_rows.append(row)
        elif file_name.endswith('.xlsx') or file_name.endswith('.xls'):
            header_bytes = uploaded_file.read(8)
            uploaded_file.seek(0)
            if file_name.endswith('.xlsx') and not header_bytes.startswith(b'PK'):
                raise ValueError('Invalid .xlsx file signature. Please upload a valid Excel workbook.')
            if file_name.endswith('.xls') and not (header_bytes.startswith(b'\xd0\xcf\x11\xe0') or header_bytes.startswith(b'PK')):
                raise ValueError('Invalid .xls file signature. Please upload a valid Excel workbook.')
            import openpyxl
            wb = openpyxl.load_workbook(uploaded_file, data_only=True)
            uploaded_file.seek(0)
            sheet = wb.active
            source_headers = [str(cell.value or '').strip() for cell in sheet[1] if str(cell.value or '').strip()]
            raw_header_row = [str(cell.value or '').strip() for cell in sheet[1]]
            for row in sheet.iter_rows(min_row=2, values_only=True):
                if not any(v is not None and str(v).strip() != '' for v in row):
                    continue
                row_dict = {}
                for i, val in enumerate(row):
                    if i < len(raw_header_row) and raw_header_row[i]:
                        row_dict[raw_header_row[i]] = val
                raw_rows.append(row_dict)
        else:
            raise ValueError('Unsupported file format. Please upload a .csv or .xlsx file.')
    elif json_rows is not None:
        raw_rows = list(json_rows)
        if raw_rows:
            source_headers = list(raw_rows[0].keys())
    else:
        raise ValueError('No file or houses data provided for import.')

    ignored_columns = [h for h in source_headers if h and normalize_col_key(h) not in ALLOWED_IMPORT_KEYS]

    # Nullify any column outside the 8 allowed template headers and sanitize formula prefixes
    sanitized_rows = []
    for row in raw_rows:
        clean = {}
        for k, v in row.items():
            if k is None:
                continue
            norm = normalize_col_key(k)
            if norm in ALLOWED_IMPORT_KEYS:
                clean[norm] = _sanitize_import_cell(v)
            else:
                clean[norm] = None
        sanitized_rows.append(clean)

    return sanitized_rows, ignored_columns


def _parse_house_id_and_type(raw_val):
    text = str(raw_val or '').strip()
    case_id = ''
    m_id = re.search(r'\b([A-Z]{2,6}-\d{3,10})\b', text, re.I)
    if m_id:
        case_id = m_id.group(1).upper()

    upper = text.upper().replace(' ', '_')
    if 'COMPLETE' in upper:
        project_type = 'COMPLETED'
    elif 'UNDER' in upper or 'CONSTRUCT' in upper:
        project_type = 'UNDER_CONSTRUCTION'
    else:
        project_type = 'VACANT_PLOT'
    return case_id, project_type


def _parse_owner_info(raw_val):
    text = str(raw_val or '').strip()
    if not text:
        return '', '', ''

    formatted_cnic = ''
    cnic_match = re.search(r'(\d{5}[-\s]?\d{7}[-\s]?\d)', text)
    if cnic_match:
        digits = re.sub(r'\D', '', cnic_match.group(1))
        if len(digits) == 13:
            formatted_cnic = f'{digits[:5]}-{digits[5:12]}-{digits[12]}'
        text_wo_cnic = text.replace(cnic_match.group(1), ' ')
    else:
        text_wo_cnic = text

    phone = ''
    phone_match = re.search(r'(\+?92[\s-]?\d{3}[\s-]?\d{7}|03\d{2}[-\s]?\d{7})', text_wo_cnic)
    if phone_match:
        phone = phone_match.group(1).strip()
        text_wo_phone = text_wo_cnic.replace(phone_match.group(1), ' ')
    else:
        text_wo_phone = text_wo_cnic

    parts = [p.strip(' \t\r\n-|,•') for p in re.split(r'[|\n,•]+', text_wo_phone) if p.strip(' \t\r\n-|,•')]
    owner_name = parts[0] if parts else ''
    return owner_name, formatted_cnic, phone


def _parse_location(raw_val):
    text = str(raw_val or '').strip()
    parts = [p.strip() for p in re.split(r'[|\n•,]+', text) if p.strip()]

    division = ''
    district = ''
    remaining = []

    div_lookup = {d.lower(): d for d in PUNJAB_DIVISIONS_LIST}
    dist_lookup = {k.lower(): k for k in PUNJAB_DISTRICT_META}

    for part in parts:
        low = part.lower()
        if not district and low in dist_lookup:
            district = dist_lookup[low]
            division = division or PUNJAB_DISTRICT_META[district][0]
        elif not division and low in div_lookup:
            division = div_lookup[low]
        else:
            remaining.append(part)

    if not district and division:
        district = division
    if not division:
        division = PUNJAB_DISTRICT_META.get(district, ('Lahore', 31.5204, 74.3587))[0] if district else 'Lahore'
    if not district:
        district = parts[0] if parts else 'Lahore'
        if parts:
            remaining = parts[1:]

    tehsil = remaining[0] if remaining else district
    address = ', '.join(remaining) if remaining else f'{tehsil}, {district}'
    lat, lng = (PUNJAB_DISTRICT_META.get(district, ('Lahore', 31.5204, 74.3587))[1:])
    return division, district, tehsil, address, lat, lng


def _parse_compliance_peq(raw_val):
    text = str(raw_val or '').strip()
    if not text:
        return ComplianceStatus.PENDING, ComplianceStatus.PENDING, ComplianceStatus.PENDING

    def to_status(token):
        low = str(token or '').lower()
        if any(w in low for w in ('complete', 'pass', 'yes', 'ok', '100', 'done')):
            return ComplianceStatus.COMPLETED
        return ComplianceStatus.PENDING

    parts = [p.strip() for p in re.split(r'[/|,\s]+', text) if p.strip() and ':' in p or any(w in p.lower() for w in ('pending', 'complete', 'pass', 'ok'))]
    if len(parts) >= 3:
        return to_status(parts[0]), to_status(parts[1]), to_status(parts[2])
    tokens = [p.strip() for p in re.split(r'[/|,]+', text) if p.strip()]
    p_st = to_status(tokens[0]) if len(tokens) > 0 else ComplianceStatus.PENDING
    e_st = to_status(tokens[1]) if len(tokens) > 1 else ComplianceStatus.PENDING
    q_st = to_status(tokens[2]) if len(tokens) > 2 else ComplianceStatus.PENDING
    return p_st, e_st, q_st


def _normalize_status(raw_val, project_type):
    if project_type == 'COMPLETED':
        return 'Completed'
    text = str(raw_val or '').strip().lower()
    mapping = {
        'pending': 'Pending',
        'approved': 'Approved',
        'under construction': 'Under Construction',
        're-visit': 'Re-Visit',
        'revisit': 'Re-Visit',
        'completed': 'Completed',
        'rejected': 'Rejected',
    }
    return mapping.get(text, 'Pending')


def parse_and_validate_house_rows(sanitized_rows):
    """Parse allowed 8-column rows and run validation & duplicate checks."""
    existing_cnics = set(Project.objects.exclude(owner_cnic='').values_list('owner_cnic', flat=True))
    existing_case_ids = set(Project.objects.values_list('case_id', flat=True))

    seen_cnics = set()
    seen_ids = set()
    all_juniors = list(JuniorEngineer.objects.all())
    all_field_users = list(User.objects.filter(role=UserRole.FIELD_ENGINEER))

    parsed = []
    for idx, row in enumerate(sanitized_rows, start=1):
        case_id, project_type = _parse_house_id_and_type(row.get('houseidtype'))
        owner_name, formatted_cnic, phone = _parse_owner_info(row.get('ownerinfo'))
        division, district, tehsil, address, lat, lng = _parse_location(row.get('location'))
        engineer_input = str(row.get('assignedengineer') or '').strip()
        milestone_progress_text = str(row.get('milestoneprogress') or '').strip()
        plans_status, env_status, quality_status = _parse_compliance_peq(row.get('compliancepeq'))
        house_status = _normalize_status(row.get('status'), project_type)

        matched_junior = None
        matched_user = None
        final_engineer_name = engineer_input or 'Unassigned'
        if engineer_input:
            eng_clean = engineer_input.lower().replace('engr.', '').replace('engr', '').strip()
            for je in all_juniors:
                if eng_clean and eng_clean in je.name.lower():
                    matched_junior = je
                    final_engineer_name = je.name
                    break
            if not matched_junior:
                for fe in all_field_users:
                    full_n = (fe.get_full_name() or fe.username).lower()
                    if eng_clean and eng_clean in full_n:
                        matched_user = fe
                        final_engineer_name = fe.get_full_name() or fe.username
                        break

        errors = []
        if not owner_name:
            errors.append('Owner Info (Name) is required.')

        is_duplicate = False
        duplicate_reason = ''
        existing_ref = ''
        if formatted_cnic and (formatted_cnic in existing_cnics or formatted_cnic in seen_cnics):
            is_duplicate = True
            duplicate_reason = f'Duplicate CNIC: {formatted_cnic} already exists.'
            match = Project.objects.filter(owner_cnic=formatted_cnic).first()
            existing_ref = match.case_id if match else 'Batch duplicate'
        elif case_id and (case_id in existing_case_ids or case_id in seen_ids):
            is_duplicate = True
            duplicate_reason = f'Duplicate House ID: {case_id} already exists.'
            existing_ref = case_id

        if not errors and not is_duplicate:
            if formatted_cnic:
                seen_cnics.add(formatted_cnic)
            if case_id:
                seen_ids.add(case_id)

        parsed.append({
            'row_index': idx,
            'house_id_type': row.get('houseidtype') or '',
            'case_id': case_id,
            'project_type': project_type,
            'owner_info': row.get('ownerinfo') or '',
            'owner_name': owner_name,
            'owner_cnic': formatted_cnic,
            'owner_phone': phone,
            'location': row.get('location') or f'{division} | {district}',
            'division': division,
            'district': district,
            'tehsil': tehsil,
            'address': address,
            'lat': lat,
            'lng': lng,
            'assigned_engineer_name': final_engineer_name,
            'matched_junior': matched_junior,
            'matched_user': matched_user,
            'milestone_progress': milestone_progress_text or ('100%' if project_type == 'COMPLETED' else 'Foundation (0%)'),
            'compliance_peq': row.get('compliancepeq') or f'{plans_status}/{env_status}/{quality_status}',
            'plans_status': plans_status,
            'environment_status': env_status,
            'quality_status': quality_status,
            'status': house_status,
            'actions': row.get('actions') or '',
            'errors': errors,
            'is_duplicate': is_duplicate,
            'duplicate_reason': duplicate_reason,
            'existing_ref': existing_ref,
            'is_valid': len(errors) == 0 and not is_duplicate,
        })

    return parsed
