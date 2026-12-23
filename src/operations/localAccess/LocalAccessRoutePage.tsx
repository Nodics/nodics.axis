/** @owner loyaltyWallet, wasteCore, customerReview, customerFeedback, commsSchema · Signed owner decisions for the selected local receiver. */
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

/** Selection describes routing only. Credentials and provider readiness stay with Communication. */
const transportLabel = {
  SELECTED: 'Provider selected',
  UNSELECTED: 'No provider selected',
  DISABLED: 'Delivery disabled',
  SANDBOX: 'Sandbox only',
  UNAVAILABLE: 'Provider unavailable',
};
type Decision = {
  delivery?: { inherited: boolean; transport: keyof typeof transportLabel };
  participation?: boolean;
  enterpriseCode: string;
  selection: string | null;
  enabled: boolean;
} & (
  | { canChange: boolean; expectedCode: string; revision: number }
  | { canChange: false; expectedCode?: never; revision?: never }
);
const valid = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,191}$/.test(value);
/** Never select a different server when the registered receiver becomes unavailable. */
export function LocalAccessRoutePage({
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
  const kind = workspace?.viewCode;
  const wallet = kind === 'wallet';
  const owner = wallet
    ? 'loyaltyWallet'
    : kind === 'delivery'
      ? 'commsSchema'
      : kind === 'reviews'
        ? 'customerReview'
        : kind === 'feedback'
          ? 'customerFeedback'
          : 'wasteCore';
  const api = wallet
    ? 'loyaltyApi'
    : kind === 'delivery'
      ? 'commsApi'
      : kind === 'reviews' || kind === 'feedback'
        ? 'engagementApi'
        : 'wasteApi';
  const matches = (bootstrap.moduleConnections[api] ?? []).filter(
    (item) =>
      item.moduleName === api &&
      item.runtimeRole?.code === selector?.runtimeRoleCode &&
      item.runtimeRole?.publication === 'OPERATIONAL' &&
      ['UP', 'DEGRADED'].includes(item.state),
  );
  const receiver = matches.length === 1 ? matches[0] : undefined;
  if (
    !receiver?.endpoint ||
    !selector?.runtimeRoleCode ||
    selector.publicationRole !== 'OPERATIONAL' ||
    navigation.moduleName !== owner ||
    workspace?.workspaceCode !== owner + '.localAccess' ||
    workspace.renderer !== 'axis.workspace.native' ||
    navigation.featureState !== 'ACTIVE' ||
    !['UP', 'DEGRADED'].includes(navigation.availability) ||
    !(
      wallet ||
      kind === 'reviews' ||
      kind === 'feedback' ||
      kind === 'delivery' ||
      kind === 'carbon' ||
      kind === 'material'
    )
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
          kind,
          selector,
          receiver.instanceId,
          receiver.endpoint,
        ])}
        api={api}
        config={config}
        kind={kind}
      />
    </WorkspaceContainer>
  );
}

function Settings({
  api,
  config,
  kind,
}: {
  api: string;
  config: OperationalOwnerConfiguration;
  kind: string;
}) {
  const wallet = kind === 'wallet';
  const delivery = kind === 'delivery';
  const engagement = kind === 'reviews' || kind === 'feedback';
  const choices: [[string, string], [string, string]] = wallet
    ? [
        ['provision', 'Open a test wallet'],
        ['fund', 'Add test credits'],
      ]
    : delivery
      ? [
          ['telegram', 'Telegram'],
          ['smtp', 'Employee email'],
        ]
      : engagement
        ? [
            ['public', 'Public participation'],
            ['signed', 'Signed participation'],
          ]
        : [
            ['simulate', 'Generate simulated results'],
            ['consume', 'Use simulated evidence'],
          ];
  const [operation, setOperation] = useState(choices[0][0]);
  const telegram = operation === 'telegram';
  const [reference, setReference] = useState('');

  const [beneficiary, setBeneficiary] = useState('');
  const [program, setProgram] = useState('');
  const [unit, setUnit] = useState('');
  const [reason, setReason] = useState('');
  const target = [beneficiary, program, unit];
  const command = useMutation({
    retry: false,
    mutationFn: async (current?: Decision) => {
      if (current && current.canChange !== true) throw Error('Check access again.');
      const selection =
        telegram && !current?.enabled ? reference.trim() : current?.selection;
      const path =
        delivery || engagement
          ? '/administration/' + kind + '/' + operation
          : wallet
            ? '/admin/test-credit-access/' +
              operation +
              '/' +
              target.map(encodeURIComponent).join('/')
            : '/waste/simulation-access/' + kind + '/' + operation;
      const body = current
        ? {
            expectedCode: current.expectedCode,
            expectedRevision: current.revision,
            enabled: !current.enabled,
            reason: reason.trim(),
            ...(wallet || engagement ? {} : { selection }),
          }
        : undefined;
      const row = await invokeOperationalOwner<Decision>(
        config,
        api,
        path,
        body,
        body ? 'POST' : 'GET',
      );
      const reader =
        (kind === 'carbon' || kind === 'material') && row?.canChange === false;
      if (
        row?.enterpriseCode !== (wallet ? beneficiary : config.enterpriseCode) ||
        typeof row.canChange !== 'boolean' ||
        (reader
          ? Object.hasOwn(row, 'expectedCode') || Object.hasOwn(row, 'revision')
          : typeof row.expectedCode !== 'string' ||
            !/^operation-[a-f0-9]{64}$/.test(row.expectedCode) ||
            typeof row.revision !== 'number' ||
            !Number.isSafeInteger(row.revision) ||
            row.revision < 0) ||
        typeof row.enabled !== 'boolean' ||
        (delivery &&
          (!row.delivery ||
            typeof row.delivery.inherited !== 'boolean' ||
            !Object.hasOwn(transportLabel, row.delivery.transport) ||
            (row.delivery.inherited && (row.enabled || row.revision !== 0)) ||
            (telegram &&
              row.selection !== null &&
              (typeof row.selection !== 'string' ||
                !/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(row.selection))))) ||
        (wallet || engagement
          ? row.selection !== null
          : !(telegram && !row.enabled && row.selection === null) &&
            !valid(row.selection)) ||
        (current &&
          (!row.canChange ||
            row.revision !== current.revision + 1 ||
            row.expectedCode !== current.expectedCode ||
            row.enabled === current.enabled ||
            row.selection !== selection))
      )
        throw Error('Check access again.');
      return row;
    },
    onSuccess: (row) => {
      setReason('');
      setReference(row.selection ?? '');
    },
  });
  const clear = () => {
    command.reset();
    setReference('');
    setReason('');
  };
  const current = command.data;
  return (
    <Paper sx={{ p: 3, maxWidth: 680 }}>
      <Stack spacing={2}>
        <Typography>
          {delivery
            ? 'Choose an outbound channel. Sender permissions are managed separately.'
            : engagement
              ? 'Check who can use this service. Each person still needs permission for their own activity.'
              : wallet
                ? 'Choose who can receive test credits. This does not open a wallet or change a balance.'
                : 'Generating simulated results and using them are separate choices. Changes apply to this local workspace.'}
        </Typography>
        <TextField
          select
          label="Operation"
          value={operation}
          disabled={command.isPending}
          onChange={(event) => {
            clear();
            setOperation(event.target.value);
          }}
        >
          {choices.map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        {wallet &&
          ['Receiving Enterprise', 'Program code', 'Reward type'].map(
            (label, index) => (
              <TextField
                key={label}
                label={label}
                value={target[index]}
                disabled={command.isPending}
                onChange={(event) => {
                  clear();
                  [setBeneficiary, setProgram, setUnit][index]?.(event.target.value);
                }}
              />
            ),
          )}
        <Button
          disabled={command.isPending || (wallet && !target.every(valid))}
          onClick={() => command.mutate(undefined)}
        >
          Check current access
        </Button>
        {command.isError && (
          <Alert severity="warning">
            Access could not be confirmed. Check the imported records and your
            permissions, then check current access again before making changes.
          </Alert>
        )}
        {current && (
          <>
            <Alert severity="info">
              {delivery && current.delivery ? (
                <>
                  {current.delivery.inherited
                    ? 'Inherited from deployment'
                    : current.enabled
                      ? 'Approved for delivery'
                      : 'Approval withdrawn'}
                  {' · '}
                  {transportLabel[current.delivery.transport]}
                  {current.selection &&
                    !current.delivery.inherited &&
                    ' · ' + current.selection}
                </>
              ) : (
                <>
                  {current.enabled ? 'Enabled' : 'Disabled'}
                  {current.selection
                    ? ' · Qualification ' + current.selection
                    : ' · ' + current.enterpriseCode}
                </>
              )}
            </Alert>
            {delivery && (
              <Typography>
                This decision affects the whole tenant. Provider selection does not
                confirm delivery or credential readiness.
              </Typography>
            )}
            {engagement && (
              <Typography>
                {current.participation
                  ? current.canChange
                    ? 'This change affects only your Enterprise.'
                    : 'This service is unavailable for your Enterprise while shared access is off.'
                  : 'This change affects every Enterprise using this service in the current tenant.'}
              </Typography>
            )}
            {current.canChange === true && (
              <>
                {telegram && !current.enabled && (
                  <TextField
                    label="Credential reference"
                    helperText="Confirm the configured reference name. Never paste a bot token."
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                )}
                <TextField
                  label="Reason for change"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <Button
                  variant="contained"
                  disabled={
                    (telegram &&
                      !current.enabled &&
                      !/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(reference.trim())) ||
                    !reason.trim() ||
                    reason.trim().length > 1000
                  }
                  onClick={() => command.mutate(current)}
                >
                  {current.participation && engagement
                    ? current.enabled
                      ? 'Pause for this Enterprise'
                      : 'Resume for this Enterprise'
                    : current.enabled
                      ? 'Withdraw access'
                      : delivery &&
                          current.delivery?.inherited &&
                          current.delivery.transport === 'SELECTED'
                        ? 'Record approval'
                        : 'Enable access'}
                </Button>
              </>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}
