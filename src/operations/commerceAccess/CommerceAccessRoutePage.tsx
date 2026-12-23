/** @owner store, product, digitalCore · Signed owner decisions for a single discovered Commerce receiver. */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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

const paths = {
  store: '/store-access',
  product: '/direct-catalogue',
  digitalCore: '/redemption-enrollment',
} as const;
type Owner = keyof typeof paths;
type Decision = {
  participation?: boolean;
  canChange: boolean;
  expectedCode: string;
  enterpriseCode: string;
  revision: number;
  selection: string | null;
  enabled: boolean;
};
const valid = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,191}$/.test(value);
const outlets = ['STORE_REQUIRED', 'ENTERPRISE_ONLY'];
type Change = {
  current: Decision;
  selection: string;
  enabled: boolean;
  reason: string;
};

async function review(
  config: OperationalOwnerConfiguration,
  owner: Owner,
  path: string,
  change?: Change,
) {
  if (change && change.current.canChange !== true) throw Error('Check access again.');
  const body = change
    ? {
        expectedRevision: change.current.revision,
        expectedCode: change.current.expectedCode,
        selection: change.selection,
        enabled: change.enabled,
        reason: change.reason,
      }
    : undefined;
  const row = await invokeOperationalOwner<Decision>(
    config,
    owner,
    path,
    body,
    body ? 'POST' : 'GET',
  );
  if (
    !valid(row?.enterpriseCode) ||
    (owner !== 'store' && row.enterpriseCode !== config.enterpriseCode) ||
    (row.participation === true &&
      (owner !== 'store' || row.enterpriseCode !== config.enterpriseCode)) ||
    typeof row.expectedCode !== 'string' ||
    !/^operation-[a-f0-9]{64}$/.test(row.expectedCode) ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 0 ||
    typeof row.enabled !== 'boolean' ||
    (row.selection !== null && !valid(row.selection)) ||
    (row.enabled && !row.selection) ||
    (owner === 'digitalCore' &&
      row.selection !== null &&
      !outlets.includes(row.selection)) ||
    (owner === 'store' && row.enabled && row.enterpriseCode !== row.selection) ||
    (change &&
      (row.expectedCode !== change.current.expectedCode ||
        row.participation !== change.current.participation ||
        row.revision !== change.current.revision + 1 ||
        row.enterpriseCode !== change.current.enterpriseCode ||
        row.enabled !== change.enabled ||
        row.selection !== change.selection))
  )
    throw Error('Owner decision could not be verified.');
  return row;
}

/** Never select a different server when the registered receiver becomes unavailable. */
export function CommerceAccessRoutePage({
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
  const owner = navigation.moduleName as Owner;
  const available =
    Object.hasOwn(paths, owner) &&
    workspace?.workspaceCode === owner + '.ownerAccess' &&
    workspace.viewCode === 'administration' &&
    workspace.renderer === 'axis.workspace.native' &&
    navigation.featureState === 'ACTIVE' &&
    ['UP', 'DEGRADED'].includes(navigation.availability) &&
    selector?.runtimeRoleCode &&
    selector.publicationRole === (owner === 'product' ? 'STAGED' : 'OPERATIONAL');
  const matches = available
    ? (bootstrap.moduleConnections[owner] ?? []).filter(
        (item) =>
          item.moduleName === owner &&
          item.runtimeRole?.code === selector.runtimeRoleCode &&
          item.runtimeRole?.publication === selector.publicationRole &&
          ['UP', 'DEGRADED'].includes(item.state),
      )
    : [];
  const receiver = matches.length === 1 ? matches[0] : undefined;
  const config = {
    bootstrap,
    accessToken,
    sessionGeneration,
    enterpriseCode: runtime.enterpriseCode,
    timeoutMs: runtime.requestTimeoutMs,
    ownerSelector: selector,
  };
  const key = JSON.stringify([
    sessionGeneration,
    runtime.projectCode,
    bootstrap.tenantCode,
    runtime.enterpriseCode,
    owner,
    selector,
    receiver?.instanceId,
    receiver?.endpoint,
  ]);
  return (
    <WorkspaceContainer>
      <WorkspaceHeading title={navigation.label} />
      {receiver?.endpoint ? (
        <Settings key={key} config={config} owner={owner} />
      ) : (
        <Alert severity="warning">
          The responsible team’s workspace is unavailable. Refresh before continuing.
        </Alert>
      )}
    </WorkspaceContainer>
  );
}

function Settings({
  owner,
  config,
}: {
  owner: Owner;
  config: OperationalOwnerConfiguration;
}) {
  const [purpose, setPurpose] = useState('cart');
  const [store, setStore] = useState('');
  const [choice, setChoice] = useState('');
  const [reason, setReason] = useState('');
  const path =
    paths[owner] +
    (owner === 'store' ? '/' + purpose + '/' + encodeURIComponent(store) : '');
  const action = useMutation({
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (change?: Change) => review(config, owner, path, change),
    onSuccess: (row) => {
      setReason('');
      setChoice(row.selection ?? '');
    },
  });
  const reset = () => {
    action.reset();
    setChoice('');
    setReason('');
  };
  const current = action.isSuccess ? action.data : undefined;
  const selected = owner === 'store' ? current?.enterpriseCode : choice;
  const ready = reason.trim().length > 0 && reason.trim().length <= 1000;
  const label =
    owner === 'store'
      ? 'Store placement access'
      : owner === 'product'
        ? 'Direct listings'
        : 'Merchant redemption';
  return (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Typography>
          {owner === 'store'
            ? 'Choose which activity may look up a Store. Access is tied to its current owner.'
            : owner === 'product'
              ? 'Choose a Staged catalogue for listings without a Store. This does not publish products.'
              : 'Choose how your Enterprise accepts coupons. Staff permissions and coupon checks still apply.'}
        </Typography>
        {owner === 'store' ? (
          <>
            <TextField
              select
              label="Activity"
              value={purpose}
              disabled={action.isPending}
              onChange={(event) => {
                setPurpose(event.target.value);
                reset();
              }}
            >
              <MenuItem value="cart">Shopping cart</MenuItem>
              <MenuItem value="listing">Product listing</MenuItem>
            </TextField>
            <TextField
              label="Store code"
              value={store}
              disabled={action.isPending}
              onChange={(event) => {
                setStore(event.target.value);
                reset();
              }}
            />
          </>
        ) : (
          <Typography>Enterprise · {config.enterpriseCode}</Typography>
        )}
        <Button
          disabled={action.isPending || (owner === 'store' && !valid(store))}
          onClick={() => action.mutate(undefined)}
        >
          Check current access
        </Button>
        {action.isError ? (
          <Alert severity="warning">
            The decision could not be confirmed. Check current access before making
            another change.
          </Alert>
        ) : null}
        {current ? (
          <>
            {owner === 'store' ? (
              <>
                <Typography>Store owner · {current.enterpriseCode}</Typography>
                {current.participation && (
                  <Typography>
                    Only this activity for this Store is affected. Service access stays
                    unchanged.
                  </Typography>
                )}
              </>
            ) : null}
            <Alert severity={current.enabled ? 'success' : 'info'}>
              {label} · {current.enabled ? 'Enabled' : 'Disabled'}
            </Alert>
            {current.canChange === true && (
              <>
                {owner === 'digitalCore' ? (
                  <TextField
                    select
                    label="Where customers can redeem"
                    value={choice}
                    onChange={(event) => setChoice(event.target.value)}
                  >
                    <MenuItem value="STORE_REQUIRED">
                      Require an eligible Store
                    </MenuItem>
                    <MenuItem value="ENTERPRISE_ONLY">
                      Redeem at Enterprise level
                    </MenuItem>
                  </TextField>
                ) : owner === 'product' ? (
                  <TextField
                    label="Staged catalogue code"
                    value={choice}
                    onChange={(event) => setChoice(event.target.value)}
                  />
                ) : null}
                <TextField
                  label="Reason for change"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <Stack direction="row" spacing={2}>
                  {!(current.participation && current.enabled) && (
                    <Button
                      variant="contained"
                      disabled={
                        !ready ||
                        !valid(selected) ||
                        (current.enabled && selected === current.selection)
                      }
                      onClick={() => {
                        if (valid(selected))
                          action.mutate({
                            current,
                            enabled: true,
                            selection: selected,
                            reason: reason.trim(),
                          });
                      }}
                    >
                      {current.participation
                        ? 'Resume activity'
                        : current.enabled
                          ? 'Save change'
                          : 'Enable access'}
                    </Button>
                  )}
                  {current.enabled ? (
                    <Button
                      color="warning"
                      disabled={!ready}
                      onClick={() => {
                        if (current.selection)
                          action.mutate({
                            current,
                            enabled: false,
                            selection: current.selection,
                            reason: reason.trim(),
                          });
                      }}
                    >
                      {current.participation ? 'Pause activity' : 'Withdraw access'}
                    </Button>
                  ) : null}
                </Stack>
              </>
            )}
          </>
        ) : null}
      </Stack>
    </Paper>
  );
}
