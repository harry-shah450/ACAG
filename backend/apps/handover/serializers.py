from rest_framework import serializers

from apps.common.enums import HandoverStatus
from apps.handover.models import Handover


class HandoverSerializer(serializers.ModelSerializer):
    beneficiary_signed_by_name = serializers.CharField(source='beneficiary_signed_by.get_full_name', read_only=True, default='')
    engineer_signed_by_name = serializers.CharField(source='engineer_signed_by.get_full_name', read_only=True, default='')
    feedback_category = serializers.SerializerMethodField()
    feedback_comments = serializers.SerializerMethodField()
    feedback_created_at = serializers.SerializerMethodField()

    def _fb(self, obj):
        occ = obj.occupant_details if isinstance(obj.occupant_details, dict) else {}
        fb = occ.get('owner_feedback')
        return fb if isinstance(fb, dict) else {}

    def get_feedback_category(self, obj):
        return str(self._fb(obj).get('category') or '')

    def get_feedback_comments(self, obj):
        return str(self._fb(obj).get('comments') or '')

    def get_feedback_created_at(self, obj):
        return str(self._fb(obj).get('created_at') or '')

    class Meta:
        model = Handover
        fields = [
            'id',
            'project',
            'handover_status',
            'handover_date',
            'occupant_count',
            'occupant_details',
            'electricity_connected',
            'gas_connected',
            'drainage_connected',
            'water_supply_connected',
            'satisfaction_rating',
            'feedback_category',
            'feedback_comments',
            'feedback_created_at',
            'front_elevation_ai',
            'beneficiary_signed_at',
            'beneficiary_signed_by',
            'beneficiary_signed_by_name',
            'engineer_signed_at',
            'engineer_signed_by',
            'engineer_signed_by_name',
            'certificate_path',
            'certificate_generated_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'project',
            'certificate_path',
            'certificate_generated_at',
            'beneficiary_signed_at',
            'beneficiary_signed_by',
            'engineer_signed_at',
            'engineer_signed_by',
            'created_at',
            'updated_at',
        ]


class HandoverSummarySerializer(serializers.Serializer):
    total_handovers_completed = serializers.IntegerField()
    pending_handover_count = serializers.IntegerField()
    under_construction_count = serializers.IntegerField()
    by_division = serializers.DictField()


class HandoverRecordSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    project_id = serializers.IntegerField()
    case_id = serializers.CharField()
    owner_name = serializers.CharField()
    owner_cnic_hash = serializers.CharField()
    location = serializers.CharField()
    division = serializers.CharField()
    stage = serializers.CharField()
    handover_date = serializers.DateTimeField(allow_null=True)
    handover_status = serializers.CharField()
    electricity_connected = serializers.BooleanField()
    gas_connected = serializers.BooleanField()
    water_supply_connected = serializers.BooleanField()
    drainage_connected = serializers.BooleanField()
    beneficiary_signed = serializers.BooleanField()
    engineer_signed = serializers.BooleanField()
    satisfaction_rating = serializers.IntegerField(allow_null=True)
    feedback_category = serializers.CharField(allow_blank=True, required=False, default='')
    feedback_comments = serializers.CharField(allow_blank=True, required=False, default='')
    feedback_created_at = serializers.CharField(allow_blank=True, required=False, default='')
    front_elevation_ai = serializers.DictField()


class HandoverSignSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=['beneficiary', 'engineer'])


class HandoverUpdateSerializer(serializers.Serializer):
    handover_status = serializers.ChoiceField(choices=HandoverStatus.choices, required=False)
    occupant_count = serializers.IntegerField(required=False, allow_null=True)
    occupant_details = serializers.JSONField(required=False)
    electricity_connected = serializers.BooleanField(required=False)
    gas_connected = serializers.BooleanField(required=False)
    drainage_connected = serializers.BooleanField(required=False)
    water_supply_connected = serializers.BooleanField(required=False)
    satisfaction_rating = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=5)
    front_elevation_ai = serializers.JSONField(required=False)
