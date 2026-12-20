# Sets up the error tracker from the values of its environment, at every start, before it serves
# (docs/adr/0193-track-errors-with-bugsink-in-the-cluster.md). Bugsink makes its projects' keys and
# its tokens only in its web view; this script writes them from Secret Manager instead, through
# Bugsink's own models, so nothing is set by hand and a volume made anew comes back the same.
# What it names is all there is: one account, one team, the four projects, two tokens and, where
# a webhook is given, the Discord alert of each project. Anything else is removed.
#
# Run as `bugsink-manage shell < provision.py` after the migrations. It reads Bugsink's models, so
# a new version of Bugsink is tried against it in infra/docker/check.sh before it is released.
import json
import os
import re

from django.contrib.auth import get_user_model
from django.db import transaction

from alerts.models import MessagingServiceConfig
from bsmain.models import AuthToken
from bugsink.api_capabilities import CAPABILITY_FIELD_NAMES
from projects.models import Project, ProjectMembership, ProjectRole
from teams.models import Team, TeamMembership, TeamRole

# The projects, at fixed ids: the API builds each one's DSN from its id
# (infra/k8s/base/api.yaml)
PROJECTS = {1: 'api', 2: 'portal', 3: 'panel', 4: 'admin'}
# The projects a new issue alerts of: the API's alone, which no stranger can send to. Anyone can
# open an issue in a frontend's project through the API's tunnel, and an alert for each would flood
# the operators' mail and Discord; those are read with `mise run errors`. Every project alerts of a
# regression and of an unmuting, which only the operators' own resolving and muting make possible
NEW_ISSUE_ALERTS = {'api'}
# Events kept of each project at most; the age limit is MAX_EVENT_AGE_DAYS
RETENTION_EVENT_COUNT = 1000
TEAM = 'opos'
DISCORD = 'Discord'


def required(name, pattern=None):
    value = os.environ.get(name, '')
    if not value or (pattern and not re.fullmatch(pattern, value)):
        raise SystemExit(f'provision: {name} is missing or malformed')
    return value


admin_email = required('ERRORS_ADMIN_EMAIL', r'[^@\s]+@[^@\s]+')
admin_password = required('ERRORS_ADMIN_PASSWORD')
key = required('ERRORS_KEY', r'[0-9a-f]{32}')
upload_token = required('ERRORS_UPLOAD_TOKEN', r'[0-9a-f]{40}')
read_token = required('ERRORS_READ_TOKEN', r'[0-9a-f]{40}')
discord_webhook = os.environ.get('ERRORS_DISCORD_WEBHOOK', '').strip()

# Each token may do only what its user needs: the upload Job uploads source maps, and
# `mise run errors` reads issues, events and projects
TOKENS = {
    'opos-upload': (upload_token, {'debug-files:upload'}),
    'opos-read': (read_token, {'issues:read', 'events:read', 'projects:read'}),
}

User = get_user_model()

with transaction.atomic():
    admin, _ = User.objects.get_or_create(username=admin_email)
    admin.email = admin_email
    admin.is_superuser = True
    admin.is_staff = True
    admin.is_active = True
    admin.set_password(admin_password)
    admin.save()
    User.objects.exclude(pk=admin.pk).delete()

    team, _ = Team.objects.get_or_create(name=TEAM)
    Team.objects.exclude(pk=team.pk).delete()
    TeamMembership.objects.update_or_create(
        team=team, user=admin, defaults={'role': TeamRole.ADMIN, 'accepted': True}
    )

    for project_id, name in PROJECTS.items():
        project, _ = Project.objects.update_or_create(
            id=project_id,
            defaults={
                'team': team,
                'name': name,
                'slug': name,
                'sentry_key': key,
                'is_deleted': False,
                'retention_max_event_count': RETENTION_EVENT_COUNT,
                'alert_on_new_issue': name in NEW_ISSUE_ALERTS,
                'alert_on_regression': True,
                'alert_on_unmute': True,
            },
        )
        ProjectMembership.objects.update_or_create(
            project=project, user=admin, defaults={'role': ProjectRole.ADMIN, 'accepted': True}
        )
        discord = MessagingServiceConfig.objects.filter(project=project, kind='discord')
        if discord_webhook:
            config = json.dumps({'webhook_url': discord_webhook})
            first = discord.first()
            if first is None:
                MessagingServiceConfig.objects.create(
                    project=project, display_name=DISCORD, kind='discord', config=config
                )
            else:
                first.display_name = DISCORD
                first.config = config
                first.save()
                discord.exclude(pk=first.pk).delete()
        else:
            discord.delete()
        MessagingServiceConfig.objects.filter(project=project).exclude(kind='discord').delete()
    stray = Project.objects.exclude(id__in=PROJECTS)
    MessagingServiceConfig.objects.filter(project__in=stray).delete()
    stray.update(is_deleted=True)

    for description, (token, capabilities) in TOKENS.items():
        fields = {
            field: capability in capabilities
            for capability, field in CAPABILITY_FIELD_NAMES.items()
        }
        AuthToken.objects.update_or_create(
            description=description,
            defaults={
                'token': token,
                'is_user_bound': False,
                'is_project_bound': False,
                'user': None,
                'project': None,
                **fields,
            },
        )
    AuthToken.objects.exclude(description__in=TOKENS).delete()

print(
    f'provision: {len(PROJECTS)} projects, {len(TOKENS)} tokens, '
    f'Discord {"on" if discord_webhook else "off"}'
)
