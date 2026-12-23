/** @owner publish · Administrative control for the receiver advertised by nPublish. */
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { WorkspaceHeading } from '../../app/help/WorkspaceHelp';
import { WorkspaceContainer } from '../../app/shell/ShellPrimitives';
import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import { useAxisLocalization } from '../../localization/AxisLocalizationContext';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import type { OperationalOwnerConfiguration } from '../shared/operationalOwnerClient';
import { accessDecision, listEnterprises } from './publishingAccessClient';

const policy = {
  retry: false,
  gcTime: 0,
  staleTime: 0,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

/** Remount on a change of signed session, tenant, Enterprise or receiver. No fallback to another publisher. */
export function PublishingAccessRoutePage({
  accessToken,
  sessionGeneration,
  bootstrap,
  runtime,
  navigation,
}: {
  accessToken: string;
  sessionGeneration: number;
  bootstrap: AxisAuthenticatedBootstrap;
  runtime: AxisRuntimeConfig;
  navigation: AxisNavigationItem;
}) {
  const { format } = useAxisLocalization();
  const workspace = navigation.backendWorkspace;
  const selector = workspace?.ownerSelector;
  const owner = selectModuleConnection(bootstrap, 'publish', selector);
  const available =
    navigation.moduleName === 'publish' &&
    workspace?.renderer === 'axis.workspace.native' &&
    workspace.workspaceCode === 'publish.enterpriseAccess' &&
    workspace.viewCode === 'administration' &&
    navigation.featureState === 'ACTIVE' &&
    ['UP', 'DEGRADED'].includes(navigation.availability) &&
    selector?.runtimeRoleCode &&
    selector.publicationRole &&
    owner?.endpoint;
  const scope = JSON.stringify([
    sessionGeneration,
    runtime.projectCode,
    runtime.enterpriseCode,
    bootstrap.tenantCode,
    owner?.server,
    owner?.instanceId,
    owner?.endpoint,
    selector,
  ]);
  return (
    <WorkspaceContainer>
      <WorkspaceHeading title={workspace?.title || navigation.label} />
      {available ? (
        <AccessSession
          key={scope}
          scope={scope}
          config={{
            bootstrap,
            accessToken,
            sessionGeneration,
            enterpriseCode: runtime.enterpriseCode,
            ownerSelector: selector,
            timeoutMs: runtime.requestTimeoutMs,
          }}
        />
      ) : (
        <Alert severity="warning">
          {format('common.unavailable', 'This workspace is currently unavailable.')}
        </Alert>
      )}
    </WorkspaceContainer>
  );
}

/** Require a deliberate read after any uncertain write. A decision never publishes an item. */
function AccessSession({
  config,
  scope,
}: {
  config: OperationalOwnerConfiguration;
  scope: string;
}) {
  const { format } = useAxisLocalization();
  const [selected, select] = useState('');
  const [reason, setReason] = useState('');
  const [locked, lock] = useState(false);
  const choices = useQuery({
    ...policy,
    queryKey: ['publishing-enterprises', scope],
    queryFn: ({ signal }) => listEnterprises(config, signal),
  });
  const eligible = choices.isSuccess && choices.data.includes(selected);
  const current = useQuery({
    ...policy,
    queryKey: ['publishing-access', scope, selected],
    enabled: eligible,
    queryFn: ({ signal }) => accessDecision(config, selected, undefined, signal),
  });
  const save = useMutation({
    retry: false,
    mutationFn: () => {
      if (
        locked ||
        !eligible ||
        !current.isSuccess ||
        !current.data.canChange ||
        current.isFetching
      )
        throw new Error('Inspect access first.');
      return accessDecision(config, selected, {
        current: current.data,
        reason: reason.trim(),
      });
    },
    onError: () => lock(true),
    onSuccess: async () => {
      setReason('');
      await current.refetch();
    },
  });
  return (
    <Paper sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Typography>
          {format(
            'publish.access.about',
            'Allow a service to act for one Enterprise on this publishing server. This does not approve or publish an item.',
          )}
        </Typography>
        {choices.isError && (
          <Alert severity="warning">
            {format('publish.access.listError', 'Enterprise choices are unavailable.')}
          </Alert>
        )}
        {choices.isSuccess && !choices.data.length && (
          <Alert severity="info">
            {format(
              'publish.access.empty',
              'There are no eligible Enterprises for this server.',
            )}
          </Alert>
        )}
        {choices.isSuccess && choices.data.length > 0 && (
          <TextField
            select
            label={format('publish.access.enterprise', 'Enterprise')}
            value={eligible ? selected : ''}
            disabled={save.isPending || locked}
            onChange={(event) => {
              select(event.target.value);
              setReason('');
              save.reset();
            }}
          >
            {choices.data.map((code) => (
              <MenuItem key={code} value={code}>
                {code}
              </MenuItem>
            ))}
          </TextField>
        )}
        {eligible && (locked || current.isError) && (
          <Alert
            severity="warning"
            action={
              <Button
                disabled={current.isFetching}
                onClick={() => {
                  void current.refetch().then((result) => {
                    if (result.isSuccess) {
                      lock(false);
                      save.reset();
                      setReason('');
                    }
                  });
                }}
              >
                {format('publish.access.inspect', 'Inspect saved access')}
              </Button>
            }
          >
            {format(
              'publish.access.uncertain',
              'The current decision could not be confirmed. Inspect saved access before another change.',
            )}
          </Alert>
        )}
        {eligible && !locked && current.isSuccess && !current.isFetching && (
          <>
            <Typography>
              {current.data.enabled
                ? format('publish.access.active', 'Service access is allowed.')
                : format('publish.access.inactive', 'Service access is disabled.')}
            </Typography>
            {current.data.canChange && (
              <>
                <TextField
                  label={format('publish.access.reason', 'Reason for changing access')}
                  value={reason}
                  disabled={save.isPending}
                  onChange={(event) => setReason(event.target.value)}
                />
                <Button
                  variant="outlined"
                  disabled={
                    !reason.trim() || reason.trim().length > 1000 || save.isPending
                  }
                  onClick={() => save.mutate()}
                >
                  {current.data.enabled
                    ? format('publish.access.suspend', 'Suspend service access')
                    : format('publish.access.allow', 'Allow service access')}
                </Button>
              </>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}
