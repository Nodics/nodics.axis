import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
  alpha,
} from '@mui/material';

import type { InitializationProfile } from '../api/dataReleaseContracts';
import { dataCatalogueRuntimeLabel } from '../api/dataCatalogueSources';
import {
  isInstallableStatus,
  initializationProfileCurrent,
  ownerReleaseKey,
  releaseDisabledReason,
  initializationProfileKey as profileKey,
  typeCopy,
  type ImportExportArea,
} from '../importExportPresentation';

interface Props {
  readonly profiles: readonly InitializationProfile[];
  readonly isLoading: boolean;
  readonly operationIsPending: boolean;
  readonly errorMessage?: string | undefined;
  readonly operationError?:
    | { readonly profileKey: string; readonly message: string }
    | undefined;
  readonly unverifiedKey?: string | undefined;
  readonly operationPendingKey?: string | undefined;
  readonly operationPendingMode?: 'validate' | 'install' | undefined;
  readonly successMessage?:
    | { readonly profileKey: string; readonly message: string }
    | undefined;
  readonly onRun: (
    profile: InitializationProfile,
    mode: 'validate' | 'install',
  ) => void;
  readonly onOpenArea?: ((area: ImportExportArea) => void) | undefined;
}

function compareProfiles(
  left: InitializationProfile,
  right: InitializationProfile,
): number {
  const leftIndex = left.moduleIndex;
  const rightIndex = right.moduleIndex;
  if (leftIndex || rightIndex) {
    if (!leftIndex) return 1;
    if (!rightIndex) return -1;
    const leftParts = leftIndex.split('.').map((value) => Number(value) || 0);
    const rightParts = rightIndex.split('.').map((value) => Number(value) || 0);
    const length = Math.max(leftParts.length, rightParts.length);
    for (let index = 0; index < length; index += 1) {
      const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
      if (difference !== 0) return difference;
    }
  }
  return left.label.localeCompare(right.label);
}

/** Present setup choices, execution progress and available continuation actions. */
export function GuidedInitializationWorkspace(props: Props) {
  if (props.isLoading)
    return <Alert severity="info">Loading guided initialization profiles…</Alert>;
  if (props.errorMessage) return <Alert severity="error">{props.errorMessage}</Alert>;
  if (props.profiles.length === 0)
    return (
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography component="h2" variant="h6">
              No guided setup profile is available
            </Typography>
            <Typography color="text.secondary">
              No setup plan is available for your current access. You can still review
              and install available release data from the data tabs.
            </Typography>
          </Stack>
          <Box
            sx={{
              display: 'grid',
              gap: 1,
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
            }}
          >
            {[
              { area: 'init' as const, label: 'Initialization data' },
              { area: 'core' as const, label: 'Core data' },
              { area: 'sample' as const, label: 'Sample data' },
            ].map((item) => (
              <Button
                key={item.area}
                disabled={!props.onOpenArea}
                onClick={() => props.onOpenArea?.(item.area)}
                variant={item.area === 'init' ? 'contained' : 'outlined'}
              >
                {item.label}
              </Button>
            ))}
          </Box>
          <Alert severity="info" variant="outlined">
            If an expected plan is missing, ask your administrator to check the service
            providing it and your access to that service.
          </Alert>
        </Stack>
      </Paper>
    );
  const profileRequiresAction = (profile: InitializationProfile) =>
    props.unverifiedKey === profileKey(profile) ||
    !initializationProfileCurrent(profile);
  const groupedProfiles = [
    {
      id: 'needs-action',
      title: 'Available to review',
      help: 'Review plans for the capabilities you intend to use. Initialize a plan only when its listed releases are needed for this installation.',
      profiles: [...props.profiles.filter(profileRequiresAction)].sort(compareProfiles),
      tone: 'info' as const,
    },
    {
      id: 'current',
      title: 'Already current',
      help: 'These profiles are installed at the available release version and shown for audit.',
      profiles: [
        ...props.profiles.filter((profile) => !profileRequiresAction(profile)),
      ].sort(compareProfiles),
      tone: 'success' as const,
    },
  ].filter((group) => group.profiles.length > 0);

  const renderProfileCard = (profile: InitializationProfile) => {
    const key = profileKey(profile);
    const isPending = props.operationPendingKey === key;
    const unavailable =
      profile.blocked || profile.status === 'BLOCKED' || profile.status === 'RUNNING';
    const confirmed = !profileRequiresAction(profile);
    const installable = profile.steps
      .flatMap((step) => step.releases)
      .filter((release) => isInstallableStatus(release.status)).length;
    return (
      <Paper
        key={key}
        component="section"
        aria-label={`${profile.label}${dataCatalogueRuntimeLabel(profile) ? ` · ${dataCatalogueRuntimeLabel(profile)}` : ''}`}
        variant="outlined"
        sx={{ p: 2 }}
      >
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
          >
            <Typography component="h3" variant="h6">
              {profile.label}
            </Typography>
            <Chip
              label={
                profile.status === 'CURRENT' && !confirmed
                  ? 'Unverified'
                  : profile.status.replaceAll('_', ' ')
              }
              size="small"
              color={confirmed ? 'success' : profile.blocked ? 'error' : 'default'}
            />
            {dataCatalogueRuntimeLabel(profile) || profile.destinationRole ? (
              <Chip
                label={
                  dataCatalogueRuntimeLabel(profile) ??
                  `Target ${profile.destinationRole}`
                }
                size="small"
                variant="outlined"
              />
            ) : null}
          </Stack>
          <Typography color="text.secondary">{profile.description}</Typography>
          {profile.steps.map((step) => (
            <Stack key={step.order} spacing={1}>
              <Typography variant="body2">
                {step.order}. {typeCopy[step.dataType].label}: {step.releases.length}{' '}
                release(s),{' '}
                {step.releases.filter((release) => release.status === 'CURRENT').length}{' '}
                current
              </Typography>
              {step.releases.map((release) => {
                if (
                  ![
                    'INVALID_RELEASE',
                    'DOWNGRADE_AVAILABLE',
                    'FAILED',
                    'RUNNING',
                  ].includes(release.status)
                )
                  return null;
                const blocker = release.readiness?.blockers[0];
                return (
                  <Alert
                    key={ownerReleaseKey(release)}
                    severity={release.status === 'RUNNING' ? 'info' : 'warning'}
                  >
                    <Typography variant="subtitle2">{release.displayName}</Typography>
                    {blocker?.message ?? releaseDisabledReason(release)}
                    {release.installedVersion ? (
                      <Typography variant="body2">
                        Installed {release.installedVersion} · Available{' '}
                        {release.version}
                      </Typography>
                    ) : null}
                    <Typography variant="body2">
                      {blocker?.action ?? release.readiness?.nextAction}
                    </Typography>
                  </Alert>
                );
              })}
            </Stack>
          ))}
          {confirmed ? (
            <Alert severity="success">{profile.completionMessage}</Alert>
          ) : null}
          {props.successMessage?.profileKey === key &&
          !(confirmed && props.successMessage.message === profile.completionMessage) ? (
            <Alert severity="success">{props.successMessage.message}</Alert>
          ) : null}
          {props.operationError?.profileKey === key ? (
            <Alert severity="error">{props.operationError.message}</Alert>
          ) : null}
          {!profile.allowedActions?.length ? (
            <Alert severity="info">
              Your current access is read-only. You can review this plan, but cannot
              validate or initialize it.
            </Alert>
          ) : null}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              disabled={
                props.operationIsPending ||
                unavailable ||
                !profile.allowedActions?.includes('validate')
              }
              onClick={() => props.onRun(profile, 'validate')}
              variant="outlined"
            >
              {isPending && props.operationPendingMode === 'validate'
                ? 'Validating...'
                : 'Validate plan'}
            </Button>
            <Button
              disabled={
                props.operationIsPending ||
                unavailable ||
                installable === 0 ||
                !profile.allowedActions?.includes('install')
              }
              onClick={() => props.onRun(profile, 'install')}
              variant="contained"
            >
              {isPending && props.operationPendingMode === 'install'
                ? 'Initializing...'
                : 'Validate and initialize'}
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  };

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        Setup status describes each plan, not the readiness of the whole application.
        Nothing is initialized until you explicitly start an initialization operation.
        The Import owner validates its releases and executes their declared steps.
      </Alert>
      {groupedProfiles.map((group) => (
        <Paper
          key={group.id}
          component="section"
          variant="outlined"
          sx={(theme) => ({
            borderColor: alpha(theme.palette[group.tone].main, 0.3),
            overflow: 'hidden',
          })}
        >
          <Stack spacing={1.5} sx={{ p: { xs: 1.5, md: 2 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              sx={{
                alignItems: { sm: 'center' },
                gap: 1,
                justifyContent: 'space-between',
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
              >
                <Typography component="h2" variant="h6">
                  {group.title}
                </Typography>
                <Chip
                  label={`${group.profiles.length} profile${group.profiles.length === 1 ? '' : 's'}`}
                  size="small"
                  color={group.tone}
                />
              </Stack>
              <Typography color="text.secondary" sx={{ maxWidth: 760 }}>
                {group.help}
              </Typography>
            </Stack>
            <Stack spacing={1.25}>{group.profiles.map(renderProfileCard)}</Stack>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
