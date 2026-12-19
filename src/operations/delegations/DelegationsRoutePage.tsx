/** @owner auth · Signed owner decisions for the selected local receiver. */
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
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../shared/operationalOwnerClient';

/** Never select a different server when the registered receiver becomes unavailable. */
export function DelegationsRoutePage({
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
  const workspace = navigation.backendWorkspace;
  const selector = workspace?.ownerSelector;
  const owner = navigation.moduleName;
  const api =
    owner === 'loyaltyWallet'
      ? 'loyaltyApi'
      : owner === 'commsSchema'
        ? 'commsApi'
        : owner;
  const matches = (bootstrap.moduleConnections[api] ?? []).filter(
    (item) =>
      item.moduleName === api &&
      item.runtimeRole?.code === selector?.runtimeRoleCode &&
      item.runtimeRole?.publication === selector?.publicationRole &&
      ['UP', 'DEGRADED'].includes(item.state),
  );
  const receiver = matches.length === 1 ? matches[0] : undefined;
  if (
    !receiver?.endpoint ||
    !selector?.runtimeRoleCode ||
    !['OPERATIONAL', 'STAGED'].includes(selector.publicationRole ?? '') ||
    workspace?.workspaceCode !== owner + '.delegations' ||
    workspace.renderer !== 'axis.workspace.native' ||
    navigation.featureState !== 'ACTIVE' ||
    !['UP', 'DEGRADED'].includes(navigation.availability) ||
    workspace.viewCode !== 'administration'
  )
    return (
      <Alert severity="warning">
        The responsible team’s workspace is unavailable. Refresh before continuing.
      </Alert>
    );
  const config = {
    bootstrap,
    accessToken,
    sessionGeneration,
    enterpriseCode: runtime.enterpriseCode,
    timeoutMs: runtime.requestTimeoutMs,
    ownerSelector: selector,
  };
  return (
    <WorkspaceContainer>
      <WorkspaceHeading title={navigation.label} />
      <Settings
        key={JSON.stringify([
          sessionGeneration,
          runtime.projectCode,
          bootstrap.tenantCode,
          runtime.enterpriseCode,
          owner,
          selector,
          receiver.instanceId,
          receiver.endpoint,
        ])}
        config={config}
        api={api}
      />
    </WorkspaceContainer>
  );
}

type Choice = {
  id: string;
  label: string;
  field: string | null;
  options?: string[];
  versioned?: boolean;
};
type Decision =
  | string
  | Record<string, string | string[] | number | Record<string, string>>;
type Proposal =
  | { action: string; add: true; target?: string; version?: number }
  | { action: string; withdraw: string };
type Result = { grants: { id: string; entry: Decision }[]; revision: number };
const describe = (entry: Decision) =>
  typeof entry === 'string'
    ? entry
    : [
        entry.actionKey,
        ...(typeof entry.targetAuthority === 'object' &&
        !Array.isArray(entry.targetAuthority)
          ? Object.values(entry.targetAuthority)
          : []),
        entry.definitionCode,
        entry.version,
        entry.sourceCode,
        entry.enterpriseCode,
        entry.storeCode,
        entry.priceBookCode,
        entry.catalogVersion,
        entry.phase,
        entry.permissions,
        entry.phases,
        entry.kinds,
        entry.principalEnterpriseCode ?? entry.entCode,
        entry.serviceId,
        entry.projectCode,
        entry.environmentCode,
        entry.serverCode,
        entry.instanceCode,
        entry.assignmentCode,
      ]
        .flat()
        .filter(
          (value): value is string | number =>
            typeof value === 'string' || typeof value === 'number',
        )
        .join(' · ');

/** Show only actions supplied by the selected owner. Never retry a write following an uncertain response. */
function Settings({
  config,
  api,
}: {
  config: OperationalOwnerConfiguration;
  api: string;
}) {
  const [version, setVersion] = useState('');
  const [choice, setChoice] = useState<Choice>();
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const send = <T,>(body: unknown) =>
    invokeOperationalOwner<T>(config, api, '/administration/delegations', body, 'POST');
  const listing = useQuery({
    queryKey: [
      'delegations',
      config.sessionGeneration,
      config.bootstrap.tenantCode,
      config.enterpriseCode,
      config.ownerSelector,
      api,
    ],
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const result = await send<{ actions: Choice[] }>({ list: true });
      if (!Array.isArray(result?.actions) || !result.actions.length)
        throw Error('No actions');
      return result.actions;
    },
  });
  const load = useMutation({
    retry: false,
    mutationFn: (action: string) => send<Result>({ action }),
  });
  const preview = useMutation({
    retry: false,
    mutationFn: async (proposal: Proposal) => {
      const response = await send<{ preview: string; selected: Decision[] }>(proposal);
      if (
        !/^[a-f0-9]{64}$/.test(response?.preview) ||
        !Array.isArray(response.selected) ||
        !response.selected.length
      )
        throw Error('Missing decision');
      return { ...response, proposal };
    },
  });
  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      const review = preview.data;
      if (!review || !choice) throw Error('Review the change');
      const result = await send<Result>({
        ...review.proposal,
        preview: review.preview,
        reason: reason.trim(),
      });
      if (
        !Array.isArray(result?.grants) ||
        !Number.isSafeInteger(result.revision) ||
        result.revision < 1
      )
        throw Error('Missing receipt');
      return result;
    },
    onSuccess: () => {
      preview.reset();
      setReason('');
    },
  });
  const busy = load.isPending || preview.isPending || save.isPending;
  const reset = () => {
    preview.reset();
    setReason('');
  };
  const select = (next?: Choice) => {
    reset();
    save.reset();
    setTarget('');
    setVersion('');
    setChoice(next);
    if (next) load.mutate(next.id);
  };
  const current = save.data ?? load.data;
  const review = preview.data;
  if (listing.isError)
    return (
      <Alert severity="warning">
        Service access is unavailable. Check your permissions.
      </Alert>
    );
  return (
    <Paper sx={{ p: 3, maxWidth: 780 }}>
      <Stack spacing={2}>
        <Typography>
          Choose a responsibility to see who has access. Review the exact scope before
          confirming a change.
        </Typography>
        <TextField
          select
          label="Responsibility"
          value={choice?.id ?? ''}
          disabled={busy || listing.isPending}
          onChange={(event) =>
            select(listing.data?.find((row) => row.id === event.target.value))
          }
        >
          {(listing.data ?? []).map((row) => (
            <MenuItem value={row.id} key={row.id}>
              {row.label}
            </MenuItem>
          ))}
        </TextField>
        {choice && (
          <Button disabled={busy} onClick={() => select(choice)}>
            Refresh access
          </Button>
        )}
        {(save.isError || load.isError || preview.isError) && (
          <Alert severity="warning">
            Access could not be confirmed. Refresh access before continuing.
          </Alert>
        )}
        {choice &&
          !busy &&
          !save.isError &&
          !load.isError &&
          Array.isArray(current?.grants) && (
            <>
              {save.isSuccess && !review && (
                <Alert severity="success">Access updated.</Alert>
              )}
              <Typography variant="h6">
                Current access, including related responsibilities
              </Typography>
              {!current.grants.length && <Typography>No access granted.</Typography>}
              {current.grants.map((row) => (
                <Stack key={row.id} spacing={1}>
                  <Typography sx={{ overflowWrap: 'anywhere' }}>
                    {describe(row.entry)}
                  </Typography>
                  <Button
                    disabled={!!review}
                    onClick={() =>
                      preview.mutate({ action: choice.id, withdraw: row.id })
                    }
                  >
                    Review withdrawal
                  </Button>
                </Stack>
              ))}
              {!review && (
                <>
                  {choice.field &&
                    (choice.options ? (
                      choice.options.length ? (
                        <TextField
                          select
                          label={choice.field}
                          value={target}
                          onChange={(e) => setTarget(e.target.value)}
                        >
                          {choice.options.map((value) => (
                            <MenuItem key={value} value={value}>
                              {value}
                            </MenuItem>
                          ))}
                        </TextField>
                      ) : (
                        <Alert severity="info">
                          No eligible targets are available.
                        </Alert>
                      )
                    ) : (
                      <TextField
                        label={choice.field}
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                      />
                    ))}
                  {choice.versioned && (
                    <TextField
                      label="Workflow version"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                    />
                  )}
                  <Button
                    disabled={
                      (!!choice.field && !target.trim()) ||
                      (choice.versioned &&
                        (!/^[1-9][0-9]*$/.test(version) ||
                          !Number.isSafeInteger(Number(version))))
                    }
                    onClick={() =>
                      preview.mutate({
                        action: choice.id,
                        add: true,
                        ...(choice.field ? { target: target.trim() } : {}),
                        ...(choice.versioned ? { version: Number(version) } : {}),
                      })
                    }
                  >
                    Review new access
                  </Button>
                </>
              )}
              {review && (
                <>
                  <Typography variant="h6">
                    {'withdraw' in review.proposal ? 'Withdraw access' : 'Grant access'}
                  </Typography>
                  {review.selected.map((entry) => (
                    <Typography key={describe(entry)}>{describe(entry)}</Typography>
                  ))}
                  <TextField
                    label="Reason for change"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                  <Button
                    variant="contained"
                    disabled={!reason.trim() || reason.trim().length > 1000}
                    onClick={() => save.mutate()}
                  >
                    Confirm change
                  </Button>
                  <Button onClick={reset}>Cancel</Button>
                </>
              )}
            </>
          )}
      </Stack>
    </Paper>
  );
}
