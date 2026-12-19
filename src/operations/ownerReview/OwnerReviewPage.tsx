/**
 * @module axis/operations/ownerReview/OwnerReviewPage
 * @description Confirm a single business decision on its registered receiver using the signed session.
 * @layer presentation
 * @owner backoffice
 * @override New views require an owner route, permission, target and confirmation contract.
 */
import { useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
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

type Props = {
  accessToken: string;
  sessionGeneration: number;
  bootstrap: AxisAuthenticatedBootstrap;
  runtime: AxisRuntimeConfig;
  navigation: AxisNavigationItem;
};
const views = {
  templates: {
    owner: 'commsSchema',
    label:
      'Inspect available notifications, then choose a message and channel. Activating a template does not authorize delivery.',
  },
  delivery: {
    owner: 'fulfillmentCore',
    label:
      'Inspect a Store to set free standard delivery and choose the available return methods. Saving replaces the Store’s previous terms.',
  },
  lookup: {
    owner: 'profile',
    label:
      'Allow Order to look up this Enterprise. This gives no access to private customer evidence.',
  },
  evidence: {
    owner: 'profile',
    label:
      'Allow Waste to check a customer reference for this Enterprise. Private capture safeguards still apply.',
  },
  surface: {
    owner: 'locationMap',
    label: 'Public access lets visitors view this map without signing in.',
  },
  dispute: {
    owner: 'order',
    label: 'Choose the Store and the source of orders eligible for dispute review.',
  },
  refund: {
    owner: 'order',
    label: 'Choose which orders can be reviewed for refunds. No payment will be made.',
  },
  bids: {
    owner: 'bidding',
    label:
      'Review this Store’s bidding terms. Saving replaces the terms shown for this Store.',
  },
  credit: {
    owner: 'loyaltyWallet',
    label:
      'Choose the Enterprise that will import the Sample credit. Approval does not transfer funds.',
  },
};
type View = keyof typeof views;
type Action = 'inspect' | 'enable' | 'disable';
type Choice = { value: string; label: string };
type Review = { choices?: Choice[]; details: Record<string, string>; preview?: string };

/** Resolve only the exact active navigation owner, publication side and healthy receiver. */
export function OwnerReviewPage({
  accessToken,
  sessionGeneration,
  bootstrap,
  runtime,
  navigation,
}: Props) {
  const w = navigation.backendWorkspace;
  const selector = w?.ownerSelector;
  const view = w?.viewCode as View;
  const owner = navigation.moduleName;
  const api =
    owner === 'loyaltyWallet'
      ? 'loyaltyApi'
      : owner === 'commsSchema'
        ? 'commsApi'
        : owner;
  const staged = selector?.publicationRole === 'STAGED';
  const receivers = (bootstrap.moduleConnections[api] ?? []).filter(
    (c) =>
      c.moduleName === api &&
      c.runtimeRole?.code === selector?.runtimeRoleCode &&
      c.runtimeRole?.publication === selector?.publicationRole &&
      ['UP', 'DEGRADED'].includes(c.state),
  );
  const receiver = receivers.length === 1 ? receivers[0] : undefined;
  if (
    !Object.prototype.hasOwnProperty.call(views, view) ||
    views[view].owner !== owner ||
    w?.workspaceCode !== owner + '.review.' + view ||
    w.renderer !== 'axis.workspace.native' ||
    !selector?.runtimeRoleCode ||
    (staged
      ? !['dispute', 'bids'].includes(view)
      : selector.publicationRole !== 'OPERATIONAL') ||
    navigation.featureState !== 'ACTIVE' ||
    !['UP', 'DEGRADED'].includes(navigation.availability) ||
    !receiver?.endpoint
  )
    return (
      <Alert severity="warning">
        Refresh the workspace to check availability and access.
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
      <Decision
        key={JSON.stringify([
          sessionGeneration,
          runtime.projectCode,
          bootstrap.tenantCode,
          runtime.enterpriseCode,
          owner,
          view,
          selector,
          receiver.instanceId,
          receiver.endpoint,
        ])}
        config={config}
        view={view}
        staged={staged}
        api={api}
      />
    </WorkspaceContainer>
  );
}

/** Freeze the previewed request. A failed confirmation requires a new inspection. */
function Decision({
  config,
  view,
  staged,
  api,
}: {
  config: OperationalOwnerConfiguration;
  view: View;
  staged: boolean;
  api: string;
}) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [physical, setPhysical] = useState(false);
  const [reference, setReference] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [review, setReview] = useState<Review>();
  const [pending, setPending] = useState<Record<string, unknown>>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [choices, setChoices] = useState<Choice[]>([]);
  const [returns, setReturns] = useState<string[]>([]);
  const templates = view === 'templates';
  const delivery = view === 'delivery';
  const order = view === 'dispute' || view === 'refund';
  const bids = view === 'bids';
  const targets = templates
    ? []
    : delivery
      ? [['storeCode', 'Store code']]
      : order || bids
        ? [
            ['storeCode', 'Store code'],
            ...(order && !physical ? [['applicationCode', 'Application code']] : []),
          ]
        : view === 'credit'
          ? [
              ['enterpriseCode', 'Enterprise code'],
              ['instructionCode', 'Credit instruction code'],
            ]
          : view === 'surface'
            ? [
                ['usageCode', 'Map usage code'],
                ['surfaceCode', 'Application surface code'],
              ]
            : [['enterpriseCode', 'Enterprise code']];
  const options = delivery
    ? [['promise', 'Delivery promise']]
    : bids
      ? [
          ['currency', 'Currency or points code'],
          ...(!staged
            ? [
                ['taxRootCode', 'Tax policy code'],
                ...(terms
                  ? [
                      ['policyVersion', 'Terms version'],
                      ['maximumAmount', 'Maximum amount'],
                      ['amountScale', 'Decimal places'],
                    ]
                  : []),
              ]
            : []),
        ]
      : [];
  const complete = (inputs: string[][]) =>
    inputs.every(([name]) => !!name && !!fields[name]?.trim());
  const clear = () => {
    setReview(undefined);
    setPending(undefined);
    setMessage('');
    setError('');
  };
  const edit = (fn: () => void) => {
    if (!lock.current) {
      clear();
      fn();
    }
  };
  const input = ([name = '', label]: string[]) => (
    <TextField
      key={name}
      required
      label={label}
      disabled={busy || !!pending}
      value={fields[name] ?? ''}
      onChange={(e) =>
        edit(() => {
          if (delivery && name === 'storeCode') {
            setChoices([]);
            setReturns([]);
          }
          setFields({ ...fields, [name]: e.target.value });
        })
      }
    />
  );
  const toggle = (
    label: string,
    checked: boolean,
    change: (value: boolean) => void,
  ) => (
    <FormControlLabel
      label={label}
      control={
        <Checkbox
          disabled={busy || !!pending}
          checked={checked}
          onChange={(e) => edit(() => change(e.target.checked))}
        />
      }
    />
  );
  const enable = delivery
    ? 'Save terms'
    : templates
      ? 'Activate channel'
      : bids
        ? 'Save terms'
        : view === 'surface'
          ? 'Make public'
          : view === 'credit'
            ? 'Approve instruction'
            : 'Allow';
  const disable = view === 'surface' ? 'Restrict public access' : 'Withdraw';
  async function run(action: Action, confirm = false) {
    if (lock.current || (confirm && !pending)) return;
    lock.current = true;
    setBusy(true);
    const selection = Object.fromEntries(
      [...targets, ...(action === 'enable' ? options : [])].map(([name = '']) => [
        name,
        fields[name]?.trim(),
      ]),
    );
    const body = confirm
      ? pending
      : {
          action,
          ...selection,
          ...(templates && fields.selection && { selection: fields.selection }),
          ...(delivery && action === 'enable' && { returns }),
          ...(order && { physical }),
          ...(bids &&
            !staged &&
            action === 'enable' && { allowOwnerReference: reference }),
        };
    clear();
    try {
      const result = await invokeOperationalOwner<Review & { saved?: boolean }>(
        config,
        api,
        '/administration/review/' + view,
        body,
        'POST',
      );
      if (confirm) {
        if (result?.saved !== true) throw Error();
        setMessage('Saved. Inspect the selection to see its current status.');
      } else {
        if (
          !result?.details ||
          !Object.keys(result.details).length ||
          !Object.values(result.details).every((value) => typeof value === 'string')
        )
          throw Error();
        if (result.choices) {
          if (
            !Array.isArray(result.choices) ||
            result.choices.some(
              (c) => !c || typeof c.value !== 'string' || typeof c.label !== 'string',
            )
          )
            throw Error();
          setChoices(result.choices);
        }
        setReview(result);
        if (action !== 'inspect') {
          if (result.preview && /^[0-9a-f]{64}$/.test(result.preview))
            setPending({ ...body, preview: result.preview });
          else setMessage('No change is available for this selection.');
        }
      }
    } catch {
      setError(
        confirm
          ? 'The change is unconfirmed. Inspect the current selection before trying again.'
          : 'The selection could not be verified. Check the details and your access.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Paper sx={{ p: 3, maxWidth: 760 }}>
      <Stack spacing={2}>
        <Typography>{views[view].label}</Typography>
        {staged && <Alert severity="info">This change applies to Staged only.</Alert>}
        {targets.map(input)}
        {templates && choices.length > 0 && (
          <TextField
            select
            label="Message and channel"
            disabled={busy || !!pending}
            value={fields.selection ?? ''}
            onChange={(e) => edit(() => setFields({ selection: e.target.value }))}
          >
            {choices.map((c) => (
              <MenuItem key={c.value} value={c.value}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>
        )}
        {delivery && choices.length > 0 && (
          <Stack>
            <Typography>
              Select the return methods to offer. Leaving all unchecked removes all
              return options.
            </Typography>
            {choices.map((c) => (
              <div key={c.value}>
                {toggle(c.label, returns.includes(c.value), (checked) =>
                  setReturns((old) =>
                    checked
                      ? [...old, c.value]
                      : old.filter((value) => value !== c.value),
                  ),
                )}
              </div>
            ))}
          </Stack>
        )}
        {order &&
          !staged &&
          toggle('All physical orders from this Store', physical, setPhysical)}
        {bids && !staged && (
          <>
            {toggle('Permit owner reference', reference, setReference)}
            {toggle('Include negotiated terms', terms, setTerms)}
          </>
        )}
        {options.map(input)}
        {error && <Alert severity="error">{error}</Alert>}
        {message && <Alert severity="info">{message}</Alert>}
        {review &&
          Object.entries(review.details).map(([name, value]) => (
            <Typography key={name}>
              <strong>{name}</strong> {value}
            </Typography>
          ))}
        {pending ? (
          <>
            <Alert severity="warning">
              Review the selection before confirming.{' '}
              {pending.action === 'enable' ? enable : disable}
            </Alert>
            <Stack direction="row" spacing={2}>
              <Button
                variant="contained"
                disabled={busy}
                onClick={() => void run(pending.action as Action, true)}
              >
                Confirm change
              </Button>
              <Button disabled={busy} onClick={clear}>
                Cancel
              </Button>
            </Stack>
          </>
        ) : (
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }}>
            <Button
              disabled={busy || !complete(targets)}
              onClick={() => void run('inspect')}
            >
              Inspect
            </Button>
            {review && (!templates || !!fields.selection) && (
              <>
                <Button
                  disabled={busy || !complete(options)}
                  onClick={() => void run('enable')}
                >
                  Review — {enable}
                </Button>
                <Button disabled={busy} onClick={() => void run('disable')}>
                  Review — {disable}
                </Button>
              </>
            )}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
