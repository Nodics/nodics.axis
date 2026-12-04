import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormHelperText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useUnsavedNavigationGuard } from '../../app/useUnsavedNavigationGuard';
import { WorkspaceHeading } from '../../app/help/WorkspaceHelp';
import { WorkspaceContainer } from '../../app/shell/ShellPrimitives';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import { useAxisLocalization } from '../../localization/AxisLocalizationContext';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import type { OperationalOwnerConfiguration } from '../shared/operationalOwnerClient';
import {
  availableSalesChannelCandidates,
  hasAnotherCheckoutDefault,
  legacySalesChannelCandidates,
  loadSalesChannels,
  salesChannelOptionKey,
  saveSalesChannel,
  selectSalesChannelOwner,
  type SalesChannel,
  type SalesChannelApplication,
  type SalesChannelCandidate,
  type SalesChannelCommand,
  type SalesChannelsWorkspace,
  type SalesChannelStore,
} from './salesChannelClient';

interface RouteProps {
  readonly accessToken: string;
  readonly sessionGeneration: number;
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly navigation: AxisNavigationItem;
  readonly runtime: AxisRuntimeConfig;
}

type Draft =
  | { readonly action: 'create' }
  | { readonly action: 'assign' | 'edit' | 'status'; readonly channel: SalesChannel };

/** Enters the owner-advertised workspace and retires drafts on signed scope or endpoint changes. */
export function SalesChannelsRoutePage(props: RouteProps) {
  const { bootstrap, navigation, runtime, sessionGeneration, accessToken } = props;
  const { format } = useAxisLocalization();
  const workspace = navigation.backendWorkspace;
  const owner = selectSalesChannelOwner(bootstrap, workspace?.ownerSelector);
  if (
    navigation.moduleName !== 'store' ||
    workspace?.renderer !== 'axis.workspace.native' ||
    workspace.workspaceCode !== 'store.salesChannels' ||
    workspace.viewCode !== 'administration' ||
    navigation.featureState !== 'ACTIVE' ||
    !['UP', 'DEGRADED'].includes(navigation.availability) ||
    !owner
  ) {
    return (
      <WorkspaceContainer>
        <WorkspaceHeading title={navigation.label} />
        <Alert severity="warning">
          {format('common.unavailable', 'This workspace is currently unavailable.')}
        </Alert>
      </WorkspaceContainer>
    );
  }
  const scope = [
    sessionGeneration,
    runtime.projectCode,
    runtime.enterpriseCode,
    bootstrap.tenantCode,
    owner.environment,
    owner.server,
    owner.instanceId,
    owner.endpoint,
  ];
  return (
    <SalesChannelSession
      key={JSON.stringify(scope)}
      scope={scope}
      navigation={navigation}
      configuration={{
        bootstrap,
        accessToken,
        sessionGeneration,
        enterpriseCode: runtime.enterpriseCode,
        timeoutMs: runtime.requestTimeoutMs,
        ownerSelector: workspace.ownerSelector,
      }}
    />
  );
}

/** Reads and edits one Store scope, always refreshing owner data after a confirmed save. */
function SalesChannelSession({
  scope,
  navigation,
  configuration,
}: {
  readonly scope: readonly unknown[];
  readonly navigation: AxisNavigationItem;
  readonly configuration: OperationalOwnerConfiguration;
}) {
  const { format } = useAxisLocalization();
  const [storeCode, setStoreCode] = useState('');
  const [draft, setDraft] = useState<Draft>();
  const inFlight = useRef(false);
  const read = useQuery({
    queryKey: ['sales-channels', ...scope],
    queryFn: ({ signal }) => loadSalesChannels(configuration, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const write = useMutation({
    mutationFn: (value: {
      workspace: SalesChannelsWorkspace;
      command: SalesChannelCommand;
    }) => saveSalesChannel(configuration, value.workspace, value.command),
    onSuccess: async () => {
      setDraft(undefined);
      await read.refetch();
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });
  const refreshLabel = format('common.refresh', 'Refresh');
  const refresh = async () => {
    setDraft(undefined);
    write.reset();
    await read.refetch();
  };
  const data = read.data;
  if (read.isError || !data) {
    return (
      <WorkspaceContainer>
        <WorkspaceHeading title={navigation.label} help={navigation.help} />
        {read.isError ? (
          <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
            <Alert severity="warning">
              {format('common.unavailable', 'This workspace is currently unavailable.')}
            </Alert>
            <Button disabled={read.isFetching} onClick={() => void refresh()}>
              {refreshLabel}
            </Button>
          </Stack>
        ) : (
          <Typography role="status">{format('common.loading', 'Loading…')}</Typography>
        )}
      </WorkspaceContainer>
    );
  }

  const { presentation: copy, stores, applications, candidates, canManage } = data;
  const storeNames = new Map(stores.map((store) => [store.code, store.name]));
  const applicationByCode = new Map(
    applications.map((application) => [application.code, application]),
  );
  const channelNames = new Map(
    candidates.map((candidate) => [
      salesChannelOptionKey(candidate.applicationCode, candidate.channelCode),
      candidate.displayName,
    ]),
  );
  const currentStore = stores.find((store) => store.code === storeCode);
  const channels = data.channels.filter(
    (channel) => !currentStore || channel.storeCode === currentStore.code,
  );
  const busy = read.isFetching || write.isPending;
  const submit = (command: SalesChannelCommand) => {
    if (inFlight.current || busy || write.isError || !canManage) return;
    inFlight.current = true;
    write.mutate({ workspace: data, command });
  };
  return (
    <WorkspaceContainer>
      <WorkspaceHeading
        title={copy.title}
        description={copy.description}
        help={navigation.help}
      />
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: { sm: 'center' } }}
      >
        {stores.length > 1 && (
          <Autocomplete
            options={stores}
            value={currentStore ?? null}
            getOptionLabel={(store) => store.name}
            getOptionKey={(store) => store.code}
            isOptionEqualToValue={(store, value) => store.code === value.code}
            onChange={(_event, value) => setStoreCode(value?.code ?? '')}
            sx={{ minWidth: { sm: 240 } }}
            renderInput={(parameters) => (
              <TextField
                {...parameters}
                label={copy.storesLabel}
                placeholder={copy.allStoresLabel}
              />
            )}
          />
        )}
        <Button onClick={() => void refresh()} disabled={busy}>
          {refreshLabel}
        </Button>
        {canManage && stores.length > 0 && candidates.length > 0 && (
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => setDraft({ action: 'create' })}
          >
            {copy.addChannel}
          </Button>
        )}
      </Stack>
      {!canManage && <Alert severity="info">{copy.readOnly}</Alert>}
      <Typography component="h2" variant="h5">
        {copy.channelsLabel}
      </Typography>
      {channels.length === 0 ? (
        <Typography color="text.secondary">{copy.empty}</Typography>
      ) : (
        <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {channels.map((channel) => {
            const application =
              channel.applicationCode === undefined
                ? undefined
                : applicationByCode.get(channel.applicationCode);
            const applicationUnavailable = application?.available === false;
            const channelName =
              channel.applicationCode && channel.channelCode
                ? channelNames.get(
                    salesChannelOptionKey(channel.applicationCode, channel.channelCode),
                  )
                : undefined;
            const legacyType =
              channel.channelType && copy.channelTypes[channel.channelType];
            const isActive = channel.status === 'ACTIVE';
            const statusAction = isActive ? copy.disableChannel : copy.enableChannel;
            return (
              <Paper
                key={channel.code}
                component="li"
                variant="outlined"
                sx={{ p: 2, minWidth: 0 }}
              >
                <Stack
                  direction={{ xs: 'column', md: 'row' }}
                  sx={{ justifyContent: 'space-between' }}
                  spacing={2}
                >
                  <Stack spacing={0.5} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography component="h3" variant="h6">
                      {channel.name}
                    </Typography>
                    <Stack
                      component="dl"
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={{ xs: 0.5, sm: 2 }}
                      sx={{ my: 0 }}
                    >
                      {[
                        [
                          copy.applicationsLabel,
                          application?.displayName ?? copy.manualChannelLabel,
                        ],
                        [
                          copy.channelCodeLabel,
                          channelName ?? channel.channelCode ?? legacyType,
                        ],
                        [copy.storesLabel, storeNames.get(channel.storeCode)],
                      ].map(
                        ([label, value]) =>
                          value && (
                            <Box key={label}>
                              <Typography
                                component="dt"
                                variant="caption"
                                color="text.secondary"
                              >
                                {label}
                              </Typography>
                              <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                                {value}
                              </Typography>
                            </Box>
                          ),
                      )}
                    </Stack>
                  </Stack>
                  <Stack
                    direction="row"
                    spacing={1}
                    useFlexGap
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    <Chip
                      size="small"
                      label={isActive ? copy.active : copy.inactive}
                      color={isActive ? 'success' : 'default'}
                    />
                    {applicationUnavailable && (
                      <Chip
                        size="small"
                        variant="outlined"
                        label={copy.applicationUnavailable}
                      />
                    )}
                    {channel.defaultForCheckout === true && (
                      <Chip
                        size="small"
                        variant="outlined"
                        label={copy.checkoutDefaultLabel}
                      />
                    )}
                    {canManage && (
                      <>
                        {legacySalesChannelCandidates(data, channel).length > 0 && (
                          <Button
                            disabled={busy}
                            aria-label={`${copy.assignChannel} ${channel.name}`}
                            onClick={() => setDraft({ action: 'assign', channel })}
                          >
                            {copy.assignChannel}
                          </Button>
                        )}
                        <Button
                          disabled={busy}
                          aria-label={`${copy.editChannel} ${channel.name}`}
                          onClick={() => setDraft({ action: 'edit', channel })}
                        >
                          {copy.editChannel}
                        </Button>
                        <Button
                          disabled={busy || (!isActive && applicationUnavailable)}
                          aria-label={`${statusAction} ${channel.name}`}
                          onClick={() => setDraft({ action: 'status', channel })}
                        >
                          {statusAction}
                        </Button>
                      </>
                    )}
                  </Stack>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}
      {draft && canManage && (
        <ChannelDialog
          draft={draft}
          workspace={data}
          initialStore={currentStore ?? (stores.length === 1 ? stores[0] : undefined)}
          busy={busy}
          failed={write.isError}
          close={() => setDraft(undefined)}
          refresh={() => void refresh()}
          submit={submit}
        />
      )}
    </WorkspaceContainer>
  );
}

/** Creates or changes a single channel and asks for explicit confirmation of availability changes. */
function ChannelDialog({
  draft,
  workspace,
  initialStore,
  busy,
  failed,
  close,
  refresh,
  submit,
}: {
  readonly draft: Draft;
  readonly workspace: SalesChannelsWorkspace;
  readonly initialStore: SalesChannelStore | undefined;
  readonly busy: boolean;
  readonly failed: boolean;
  readonly close: () => void;
  readonly refresh: () => void;
  readonly submit: (command: SalesChannelCommand) => void;
}) {
  const { format } = useAxisLocalization();
  const [name, setName] = useState(
    draft.action === 'edit' ? draft.channel.name : undefined,
  );
  const [store, setStore] = useState<SalesChannelStore | null>(initialStore ?? null);
  const [application, setApplication] = useState<SalesChannelApplication | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<SalesChannelCandidate | null>(
    null,
  );
  const original = draft.action === 'create' ? undefined : draft.channel;
  const wasDefault = original?.defaultForCheckout === true;
  const [defaultForCheckout, setDefaultForCheckout] = useState(wasDefault);
  const copy = workspace.presentation;
  const disabled = busy || failed;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const changed =
    (draft.action === 'edit' &&
      (name !== draft.channel.name || defaultForCheckout !== wasDefault)) ||
    (draft.action === 'assign' && application !== null) ||
    (draft.action === 'create' &&
      Boolean(
        name || application || store?.code !== initialStore?.code || defaultForCheckout,
      ));
  useUnsavedNavigationGuard(changed && !disabled);

  function requestClose() {
    if (disabled) return;
    if (changed) setConfirmDiscard(true);
    else close();
  }

  if (confirmDiscard) {
    return (
      <Dialog
        open
        onClose={() => setConfirmDiscard(false)}
        aria-labelledby="sales-channel-discard-title"
        aria-describedby="sales-channel-discard-description"
      >
        <DialogTitle id="sales-channel-discard-title">
          {format('common.unsaved.discard-title', 'Discard unsaved changes?')}
        </DialogTitle>
        <DialogContent id="sales-channel-discard-description">
          {format(
            'common.unsaved.description',
            'Changes you have not saved will be lost.',
          )}
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setConfirmDiscard(false)}>
            {format('common.unsaved.keep-editing', 'Keep editing')}
          </Button>
          <Button color="error" onClick={close}>
            {format('common.unsaved.discard', 'Discard changes')}
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
  const status =
    draft.action === 'status' &&
    (draft.channel.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
  const targetStoreCode = original?.storeCode ?? store?.code;
  const availableCandidates =
    draft.action === 'assign'
      ? legacySalesChannelCandidates(workspace, draft.channel)
      : availableSalesChannelCandidates(workspace, targetStoreCode);
  const availableApplications = new Set(
    availableCandidates.map((candidate) => candidate.applicationCode),
  );
  const activeApplications = workspace.applications.filter(
    (entry) => entry.available && availableApplications.has(entry.code),
  );
  const candidateChannels = availableCandidates.filter(
    (candidate) => candidate.applicationCode === application?.code,
  );
  const canBeDefault =
    (original?.canBeCheckoutDefault ?? selectedChannel?.canBeCheckoutDefault) === true;
  const checkoutDefaultConflict =
    canBeDefault &&
    hasAnotherCheckoutDefault(
      workspace,
      original?.storeCode ?? store?.code,
      original?.code,
    );
  const suggestedName =
    application && selectedChannel
      ? (application.displayName + ' ' + selectedChannel.displayName)
          .slice(0, 120)
          .trim()
      : '';
  const visibleName = name ?? suggestedName;
  const enteredName = visibleName.trim();
  const validName = !!enteredName && enteredName.length <= 120;
  let command: SalesChannelCommand | undefined;
  if (draft.action === 'create' && store && selectedChannel && validName) {
    command = {
      create: {
        name: enteredName,
        storeCode: store.code,
        applicationCode: selectedChannel.applicationCode,
        channelCode: selectedChannel.channelCode,
        ...(defaultForCheckout ? { defaultForCheckout: true } : {}),
      },
    };
  } else if (
    draft.action === 'edit' &&
    validName &&
    (enteredName !== draft.channel.name || defaultForCheckout !== wasDefault)
  ) {
    command = {
      original: draft.channel,
      changes: {
        ...(enteredName === draft.channel.name ? {} : { name: enteredName }),
        ...(defaultForCheckout === wasDefault ? {} : { defaultForCheckout }),
      },
    };
  } else if (draft.action === 'assign' && selectedChannel) {
    command = {
      original: draft.channel,
      changes: {
        applicationCode: selectedChannel.applicationCode,
        channelCode: selectedChannel.channelCode,
      },
    };
  } else if (draft.action === 'status' && status) {
    command = { original: draft.channel, changes: { status } };
  }
  const title =
    draft.action === 'create'
      ? copy.addChannel
      : draft.action === 'edit'
        ? copy.editChannel
        : draft.action === 'assign'
          ? copy.assignChannel
          : status === 'ACTIVE'
            ? copy.enableChannel
            : copy.disableChannel;
  return (
    <Dialog
      open
      onClose={requestClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="sales-channel-dialog-title"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled && command) submit(command);
        }}
      >
        <DialogTitle id="sales-channel-dialog-title">{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {failed && (
              <Alert severity="warning">
                {format(
                  'common.command.refreshRequired',
                  'The change could not be confirmed. Refresh before trying again.',
                )}
              </Alert>
            )}
            {draft.action === 'status' ? (
              <>
                <Typography variant="subtitle1">{draft.channel.name}</Typography>
                <DialogContentText>
                  {status === 'ACTIVE'
                    ? copy.enableConfirmation
                    : copy.disableConfirmation}
                </DialogContentText>
              </>
            ) : (
              <>
                {draft.action === 'assign' && (
                  <>
                    <Typography variant="subtitle1">{draft.channel.name}</Typography>
                    <DialogContentText>
                      {copy.assignChannelConfirmation}
                    </DialogContentText>
                  </>
                )}
                {(draft.action === 'create' || draft.action === 'assign') && (
                  <>
                    {draft.action === 'create' && (
                      <Autocomplete
                        disabled={disabled}
                        options={workspace.stores}
                        value={store}
                        getOptionLabel={(entry) => entry.name}
                        getOptionKey={(entry) => entry.code}
                        isOptionEqualToValue={(entry, value) =>
                          entry.code === value.code
                        }
                        onChange={(_event, value) => {
                          setStore(value);
                          setSelectedChannel(null);
                          setDefaultForCheckout(false);
                        }}
                        renderInput={(parameters) => (
                          <TextField
                            {...parameters}
                            label={copy.storesLabel}
                            required
                          />
                        )}
                      />
                    )}
                    <Autocomplete
                      disabled={disabled}
                      options={activeApplications}
                      value={application}
                      getOptionLabel={(entry) => entry.displayName}
                      getOptionKey={(entry) => entry.code}
                      isOptionEqualToValue={(entry, value) => entry.code === value.code}
                      onChange={(_event, value) => {
                        setApplication(value);
                        setSelectedChannel(null);
                        setDefaultForCheckout(false);
                      }}
                      renderInput={(parameters) => (
                        <TextField
                          {...parameters}
                          label={copy.applicationsLabel}
                          required
                        />
                      )}
                    />
                    <Autocomplete
                      disabled={disabled || !application || !targetStoreCode}
                      options={candidateChannels}
                      value={selectedChannel}
                      getOptionLabel={(entry) => entry.displayName}
                      getOptionKey={(entry) => entry.channelCode}
                      isOptionEqualToValue={(entry, value) =>
                        entry.channelCode === value.channelCode
                      }
                      onChange={(_event, value) => {
                        setSelectedChannel(value);
                        setDefaultForCheckout(false);
                      }}
                      renderInput={(parameters) => (
                        <TextField
                          {...parameters}
                          label={copy.channelCodeLabel}
                          required
                        />
                      )}
                    />
                  </>
                )}
                {draft.action !== 'assign' && (
                  <TextField
                    required
                    autoFocus={draft.action === 'edit'}
                    disabled={disabled}
                    label={copy.channelNameLabel}
                    slotProps={{ htmlInput: { maxLength: 120 } }}
                    value={visibleName}
                    onChange={(event) => setName(event.target.value)}
                  />
                )}
                {draft.action !== 'assign' && (wasDefault || canBeDefault) && (
                  <Box>
                    <FormControlLabel
                      label={copy.checkoutDefaultLabel}
                      control={
                        <Checkbox
                          checked={defaultForCheckout}
                          disabled={
                            disabled ||
                            (!wasDefault &&
                              ((!original && !store) || checkoutDefaultConflict))
                          }
                          slotProps={{
                            input: {
                              'aria-describedby': checkoutDefaultConflict
                                ? 'checkout-default-conflict'
                                : undefined,
                            },
                          }}
                          onChange={(_event, checked) => setDefaultForCheckout(checked)}
                        />
                      }
                    />
                    {checkoutDefaultConflict && (
                      <FormHelperText id="checkout-default-conflict">
                        {copy.checkoutDefaultConflict}
                      </FormHelperText>
                    )}
                  </Box>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          {failed ? (
            <Button onClick={refresh}>{format('common.refresh', 'Refresh')}</Button>
          ) : (
            <>
              <Button onClick={requestClose} disabled={disabled}>
                {copy.cancel}
              </Button>
              <Button type="submit" variant="contained" disabled={disabled || !command}>
                {draft.action === 'status' || draft.action === 'assign'
                  ? title
                  : copy.save}
              </Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
