from django.core.management.base import BaseCommand

from apps.accounts.mobile_ingest import sync_mobile_supabase_ingest


class Command(BaseCommand):
    help = 'Pull completed stages, photos, AI results, and visits from mobile Supabase into Django.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--case-id',
            dest='case_id',
            default=None,
            help='Optional House / Case ID to sync a single project.',
        )

    def handle(self, *args, **options):
        stats = sync_mobile_supabase_ingest(project_case_id=options.get('case_id'))
        if stats is None:
            self.stderr.write(
                self.style.WARNING('Mobile Supabase ingest skipped (credentials missing or request failed).')
            )
            return
        self.stdout.write(
            self.style.SUCCESS(
                f"Synced mobile data: projects={stats['projects_matched']}, "
                f"house_types={stats['projects_updated']}, visits={stats['visits_created']}, "
                f"milestones={stats['milestones_completed']}, photos={stats['photos_created']}, "
                f"ai_results={stats['ai_results_synced']}, compliance={stats['compliance_synced']}, "
                f"handovers={stats['handovers_synced']}"
            )
        )
