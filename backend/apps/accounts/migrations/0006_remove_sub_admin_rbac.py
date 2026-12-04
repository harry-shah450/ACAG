from django.db import migrations, models


def promote_sub_admins_to_admin(apps, schema_editor):
    User = apps.get_model('accounts', 'User')
    User.objects.filter(role='SUB_ADMIN').update(role='ADMIN')


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0005_alter_user_role_rolepermission'),
    ]

    operations = [
        migrations.RunPython(promote_sub_admins_to_admin, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='user',
            name='role',
            field=models.CharField(
                choices=[
                    ('HOUSE_OWNER', 'House Owner'),
                    ('FIELD_ENGINEER', 'Field Engineer'),
                    ('BACKEND_REVIEW_ENGINEER', 'Backend Review Engineer'),
                    ('ADMIN', 'Admin'),
                ],
                default='HOUSE_OWNER',
                max_length=30,
            ),
        ),
        migrations.DeleteModel(
            name='RolePermission',
        ),
    ]
