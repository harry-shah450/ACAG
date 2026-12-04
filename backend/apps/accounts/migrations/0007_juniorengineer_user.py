import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0006_remove_sub_admin_rbac'),
    ]

    operations = [
        migrations.AddField(
            model_name='juniorengineer',
            name='user',
            field=models.OneToOneField(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='junior_engineer_record',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
