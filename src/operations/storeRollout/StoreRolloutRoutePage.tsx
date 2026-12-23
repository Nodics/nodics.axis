/** Axis presents the selected nPublish receiver's exact Store scope and revision. */
import { useRef, useState } from 'react';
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
import { useUnsavedNavigationGuard } from '../../app/useUnsavedNavigationGuard';
import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import { useAxisLocalization } from '../../localization/AxisLocalizationContext';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import type { OperationalOwnerConfiguration } from '../shared/operationalOwnerClient';
import {
  listOwners,
  listStores,
  readRollout,
  saveRollout,
  validCode,
  type RolloutOwner,
  type Rollout,
  type StoreSelection,
} from './storeRolloutClient';

type Config = OperationalOwnerConfiguration;
const queryPolicy = {
  staleTime: 0,
  gcTime: 0,
  retry: false,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

/** Present exact Store rollout selections and the available owner decisions. */
export function StoreRolloutRoutePage({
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
    workspace.workspaceCode === 'publish.storeRollout' &&
    workspace.viewCode === 'administration' &&
    navigation.featureState === 'ACTIVE' &&
    ['UP', 'DEGRADED'].includes(navigation.availability) &&
    selector?.runtimeRoleCode &&
    ['OPERATIONAL', 'ONLINE'].includes(selector.publicationRole || '') &&
    owner?.endpoint;
  return (
    <WorkspaceContainer>
      <WorkspaceHeading title={workspace?.title || navigation.label} />
      {available && owner ? (
        <RolloutSession
          key={JSON.stringify([
            sessionGeneration,
            runtime.projectCode,
            runtime.enterpriseCode,
            bootstrap.tenantCode,
            owner.instanceId,
            owner.server,
            owner.endpoint,
            selector,
          ])}
          scope={[
            sessionGeneration,
            runtime.projectCode,
            runtime.enterpriseCode,
            bootstrap.tenantCode,
            owner.instanceId,
            owner.server,
            owner.endpoint,
            selector,
          ]}
          config={{
            accessToken,
            sessionGeneration,
            bootstrap,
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

function RolloutSession({ config, scope }: { config: Config; scope: unknown[] }) {
  const { format } = useAxisLocalization();
  const [selected, setSelected] = useState('');
  const [locked, setLocked] = useState(false);
  const owners = useQuery({
    ...queryPolicy,
    queryKey: ['store-rollout-owners', ...scope],
    queryFn: ({ signal }) => listOwners(config, signal),
  });
  const owner = owners.data?.find((o) => o.ownerModule === selected);
  if (owners.isError)
    return (
      <Alert
        severity="warning"
        action={
          <Button onClick={() => void owners.refetch()}>
            {format('common.refresh', 'Refresh')}
          </Button>
        }
      >
        {format(
          'storeRollout.ownersUnavailable',
          'The list of available publications could not be loaded.',
        )}
      </Alert>
    );
  if (!owners.data)
    return (
      <Typography role="status">{format('common.loading', 'Loading…')}</Typography>
    );
  if (!owners.data.length)
    return (
      <Alert severity="info">
        {format(
          'storeRollout.emptyOwners',
          'There are no publications available for Store rollout on this receiver.',
        )}
      </Alert>
    );
  return (
    <Stack spacing={2}>
      <TextField
        select
        label={format('storeRollout.owner', 'Publication area')}
        value={selected}
        disabled={locked}
        onChange={(e) => setSelected(e.target.value)}
      >
        {owners.data.map((o) => (
          <MenuItem key={o.ownerModule} value={o.ownerModule}>
            {o.displayName}
          </MenuItem>
        ))}
      </TextField>
      {owner && (
        <RolloutDetail
          key={owner.ownerModule}
          scope={scope}
          config={config}
          owner={owner}
          lock={setLocked}
        />
      )}
    </Stack>
  );
}

type DetailProps = {
  scope: unknown[];
  config: Config;
  owner: RolloutOwner;
  lock: (value: boolean) => void;
};
function RolloutDetail({ scope, config, owner, lock }: DetailProps) {
  const { format } = useAxisLocalization();
  const [generation, setGeneration] = useState(0);
  const read = useQuery({
    ...queryPolicy,
    queryKey: ['store-rollout', ...scope, owner.ownerModule, generation],
    queryFn: ({ signal }) => readRollout(config, owner, signal),
  });
  if (read.isError)
    return (
      <Alert
        severity="warning"
        action={
          <Button onClick={() => void read.refetch()}>
            {format('common.refresh', 'Refresh')}
          </Button>
        }
      >
        {format(
          'storeRollout.unconfirmed',
          'The saved rollout could not be confirmed.',
        )}
      </Alert>
    );
  if (read.data === undefined || read.isFetching)
    return (
      <Typography role="status">{format('common.loading', 'Loading…')}</Typography>
    );
  return (
    <RolloutEditor
      key={generation}
      owner={owner}
      scope={scope}
      config={config}
      previous={read.data}
      lock={lock}
      reload={() => {
        lock(false);
        setGeneration((n) => n + 1);
      }}
    />
  );
}

type EditRow = { selection: StoreSelection; roots: string; existing: boolean };
function RolloutEditor({
  scope,
  config,
  owner,
  previous,
  lock,
  reload,
}: DetailProps & { previous: Rollout | null; reload: () => void }) {
  const { format } = useAxisLocalization();
  const initial = () =>
    previous?.stores.map((selection) => ({
      selection,
      roots: selection.rootCodes.join('\n'),
      existing: true,
    })) ?? [];
  const [rows, setRows] = useState<EditRow[]>(initial);
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const guard = useRef(false);
  const draft = previous?.status === 'DRAFT';
  const choices = useQuery({
    ...queryPolicy,
    enabled: !review && !uncertain,
    queryKey: ['store-rollout-stores', ...scope, owner.ownerModule, page],
    queryFn: ({ signal }) => listStores(config, owner, page, signal),
  });
  const write = useMutation({
    mutationFn: (stores: StoreSelection[]) =>
      saveRollout(config, owner, previous, stores),
  });
  const stores = rows.map(({ selection, roots }) => ({
    ...selection,
    rootCodes: roots.trim() ? roots.trim().split(/\s+/) : [],
  }));
  const valid =
    stores.length > 0 &&
    stores.length <= 100 &&
    stores.every(
      (s) =>
        owner.rootCodesRequired === Boolean(s.rootCodes.length) &&
        s.rootCodes.length <= 1000 &&
        s.rootCodes.every(validCode) &&
        new Set(s.rootCodes).size === s.rootCodes.length,
    );
  const changed = JSON.stringify(previous?.stores ?? []) !== JSON.stringify(stores);
  useUnsavedNavigationGuard(changed && !uncertain);
  const editable = !review && !uncertain && !write.isPending;
  function edit(next: EditRow[]) {
    setRows(next);
    lock(true);
  }
  async function commit() {
    if (!review || guard.current || uncertain || !valid) return;
    guard.current = true;
    lock(true);
    try {
      await write.mutateAsync(stores);
      reload();
    } catch {
      setUncertain(true);
    }
  }
  const reviewLabel = previous
    ? previous.status === 'DRAFT'
      ? changed
        ? format('storeRollout.saveCorrections', 'Save corrected draft')
        : format('storeRollout.approve', 'Approve rollout')
      : format('storeRollout.confirmChanges', 'Confirm rollout changes')
    : format('storeRollout.save', 'Save draft');
  return (
    <Stack spacing={2}>
      <Typography role="status">
        {previous
          ? format(
              draft ? 'storeRollout.draft' : 'storeRollout.active',
              draft ? 'Draft awaiting approval' : 'Active rollout',
            ) +
            ' · ' +
            format('storeRollout.revision', 'Revision') +
            ' ' +
            previous.revision
          : format(
              'storeRollout.first',
              'Create a draft by choosing the Stores that may receive this publication.',
            )}
      </Typography>
      {editable && (
        <Stack spacing={1}>
          {choices.isError ? (
            <Alert
              severity="warning"
              action={
                <Button onClick={() => void choices.refetch()}>
                  {format('common.refresh', 'Refresh')}
                </Button>
              }
            >
              {format(
                'storeRollout.storeLoad',
                'Available Stores could not be loaded.',
              )}
            </Alert>
          ) : (
            <TextField
              select
              label={format('storeRollout.addStore', 'Add a Store')}
              value=""
              disabled={!choices.data || choices.isFetching || rows.length >= 100}
              onChange={(e) => {
                const store = choices.data?.stores.find(
                  (s) => s.code === e.target.value,
                );
                if (store && !rows.some((r) => r.selection.storeCode === store.code))
                  edit([
                    ...rows,
                    {
                      selection: {
                        storeCode: store.code,
                        enterpriseCode: store.enterpriseCode,
                        rootCodes: [],
                        status: 'ACTIVE',
                      },
                      roots: '',
                      existing: false,
                    },
                  ]);
              }}
            >
              {choices.data?.stores
                .filter((s) => !rows.some((r) => r.selection.storeCode === s.code))
                .map((s) => (
                  <MenuItem key={s.code} value={s.code}>
                    {s.name} · {s.code} · {s.enterpriseCode}
                  </MenuItem>
                ))}
            </TextField>
          )}
          {(page > 1 || choices.data?.hasMore) && (
            <Stack direction="row">
              <Button
                disabled={page <= 1 || choices.isFetching}
                onClick={() => setPage((n) => n - 1)}
              >
                {format('common.previous', 'Previous')}
              </Button>
              <Button
                disabled={!choices.data?.hasMore || choices.isFetching}
                onClick={() => setPage((n) => n + 1)}
              >
                {format('common.next', 'Next')}
              </Button>
            </Stack>
          )}
        </Stack>
      )}
      {rows.map((r, i) => (
        <Paper key={r.selection.storeCode} variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1}>
            <Typography component="h3" variant="subtitle1">
              {r.selection.storeCode} · {r.selection.enterpriseCode}
            </Typography>
            {r.selection.composition && (
              <Typography>
                {format('storeRollout.application', 'Application selection')} ·{' '}
                {r.selection.composition.name} / {r.selection.composition.member}
              </Typography>
            )}
            {r.selection.status === 'REVOKED' && (
              <Typography>
                {format('storeRollout.revoked', 'Store access revoked')}
              </Typography>
            )}
            {owner.rootCodesRequired &&
              (editable &&
              !r.selection.composition &&
              r.selection.status === 'ACTIVE' ? (
                <TextField
                  multiline
                  label={format(
                    'storeRollout.records',
                    'Publication record codes (one per line)',
                  )}
                  value={r.roots}
                  onChange={(e) =>
                    edit(
                      rows.map((v, j) =>
                        j === i ? { ...v, roots: e.target.value } : v,
                      ),
                    )
                  }
                />
              ) : (
                <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {r.roots}
                </Typography>
              ))}
            {editable &&
              (!r.existing || (draft && r.selection.status === 'ACTIVE')) && (
                <Button onClick={() => edit(rows.filter((_, j) => j !== i))}>
                  {format('common.remove', 'Remove')}
                </Button>
              )}
            {editable && !draft && r.existing && r.selection.status === 'ACTIVE' && (
              <Button
                color="warning"
                onClick={() =>
                  edit(
                    rows.map((v, j) =>
                      j === i
                        ? {
                            ...v,
                            selection: { ...previous!.stores[i]!, status: 'REVOKED' },
                            roots: previous!.stores[i]!.rootCodes.join('\n'),
                          }
                        : v,
                    ),
                  )
                }
              >
                {format('storeRollout.revoke', 'Revoke Store access')}
              </Button>
            )}
          </Stack>
        </Paper>
      ))}
      {uncertain ? (
        <Alert
          severity="warning"
          action={
            <Button onClick={reload}>
              {format('storeRollout.inspect', 'Inspect saved rollout')}
            </Button>
          }
        >
          {format(
            'storeRollout.uncertain',
            'The result could not be confirmed. Read the saved rollout before taking another action.',
          )}
        </Alert>
      ) : (
        <Stack direction="row" spacing={1}>
          {review ? (
            <>
              <Button
                disabled={write.isPending}
                onClick={() => {
                  setReview(false);
                  lock(changed);
                }}
              >
                {format('common.back', 'Back')}
              </Button>
              <Button
                variant="contained"
                disabled={write.isPending || !valid}
                onClick={() => void commit()}
              >
                {reviewLabel}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="contained"
                disabled={!valid || (!draft && !changed)}
                onClick={() => {
                  setReview(true);
                  lock(true);
                }}
              >
                {format('storeRollout.review', 'Review rollout')}
              </Button>
              {changed && (
                <Button
                  onClick={() => {
                    setRows(initial());
                    lock(false);
                  }}
                >
                  {format('storeRollout.discard', 'Discard changes')}
                </Button>
              )}
            </>
          )}
        </Stack>
      )}
      {review &&
        stores.some(
          (s) =>
            s.status === 'REVOKED' &&
            previous?.stores.some(
              (old) => old.storeCode === s.storeCode && old.status === 'ACTIVE',
            ),
        ) && (
          <Alert severity="warning">
            {format(
              'storeRollout.revocationNotice',
              'Confirming revocation permanently closes access for the selected Store.',
            )}
          </Alert>
        )}
    </Stack>
  );
}
