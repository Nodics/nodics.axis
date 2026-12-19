/** @file Guides an authorised employee from selecting business information to approving and using a knowledge base. */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import type {
  KnowledgeBase,
  KnowledgeBaseClient,
  KnowledgeBaseCopy,
  KnowledgeDraft,
  KnowledgeModel,
  KnowledgeModule,
  KnowledgeSelection,
} from './api/knowledgeBaseClient';

const blank: KnowledgeDraft = { name: '', sources: [] };
type Area = Pick<KnowledgeModule, 'moduleName' | 'publication'>;
type View = 'list' | 'detail' | 'name' | 'sources' | 'review';
type Choice = { models: readonly KnowledgeModel[] } | { failedAt: number };
type Choices = Readonly<Record<string, Choice>>;
type BaseAction = 'saving' | 'preparing' | 'checking' | 'changing';
type Confirmation = 'restore' | 'activate' | 'deactivate' | 'retire' | 'leave';

const areaKey = ({ moduleName, publication }: Area) =>
  JSON.stringify([moduleName, publication]);
const sourceKey = (
  source: Pick<KnowledgeSelection, 'moduleName' | 'publication' | 'schemaName'>,
) => JSON.stringify([areaKey(source), source.schemaName]);
// Bound interactive reads independently of the number of installed modules.
const discoveryBatchSize = 4;
const concurrentOwnerReads = 2;
const verifiedModels = (choice: Choice | undefined) =>
  choice && 'models' in choice ? choice.models : undefined;

const countLabel = (pattern: string, count: number) =>
  pattern.replace('{count}', String(count));

/** Maps owner lifecycle and serving state into the language used throughout this journey. */
function statusLabel(base: KnowledgeBase, copy: KnowledgeBaseCopy) {
  if (base.state === 'RETIRED') return copy.retiredState;
  if (base.state === 'DRAFT') return copy.draftState;
  if (!base.enabled) return copy.pausedState;
  if (base.state === 'BUILDING') return copy.buildingState;
  if (base.state === 'UNCONFIRMED') return copy.attentionState;
  return base.approvedSourceCount ? copy.readyState : copy.noInformation;
}

/** Reuses labels from current owner metadata. Unavailable saved identifiers stay out of the display. */
function SelectionSummary({
  sources,
  choices,
  copy,
  onRemove,
}: {
  readonly sources: readonly KnowledgeSelection[];
  readonly choices: Choices;
  readonly copy: KnowledgeBaseCopy;
  readonly onRemove?: ((source: KnowledgeSelection) => void) | undefined;
}) {
  if (!sources.length)
    return <Typography color="text.secondary">{copy.noInformation}</Typography>;
  return (
    <Stack spacing={1} aria-label={copy.selected}>
      {sources.map((source) => {
        const model = verifiedModels(choices[areaKey(source)])?.find(
          (item) => item.schemaName === source.schemaName,
        );
        const fields = source.fields.flatMap((name) => {
          const match = model?.fields.find((field) => field.name === name);
          return match ? [match.label] : [];
        });
        return (
          <Paper variant="outlined" key={sourceKey(source)} sx={{ px: 2, py: 1.5 }}>
            <Stack
              direction="row"
              sx={{ gap: 1, alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Box>
                <Typography sx={{ fontWeight: 600 }}>
                  {model?.label || copy.unavailableSource}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {fields.length === source.fields.length
                    ? fields.join(', ')
                    : countLabel(copy.detailCount, source.fields.length)}
                </Typography>
              </Box>
              {onRemove && (
                <Button size="small" onClick={() => onRemove(source)}>
                  {copy.remove}
                </Button>
              )}
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}

/** Lists bases and guides the employee through naming, choosing information, and explicit approval. */
export function KnowledgeBasesPanel({
  client,
  conversationRoute,
}: {
  readonly client: KnowledgeBaseClient;
  readonly conversationRoute?: string | undefined;
}) {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<Awaited<ReturnType<KnowledgeBaseClient['list']>>>();
  const [view, setView] = useState<View>('list');
  const [record, setRecord] = useState<KnowledgeBase>();
  const [draft, setDraft] = useState<KnowledgeDraft>(blank);
  const [pickedArea, setPickedArea] = useState('');
  const [choices, setChoices] = useState<Choices>({});
  const [batch, setBatch] = useState<readonly Area[]>([]);
  const [areaSearch, setAreaSearch] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [busy, setBusy] = useState<BaseAction>();
  const [failed, setFailed] = useState<BaseAction>();
  const [readFailed, setReadFailed] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setReadFailed(false);
    void client.list(page, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setData(result);
      },
      () => {
        if (!controller.signal.aborted) setReadFailed(true);
      },
    );
    return () => controller.abort();
  }, [client, page, refresh]);

  // Previously selected sources are hints. Every selectable area still needs a
  // fresh employee-authorized response from its own publication and receiver.
  const placements = useMemo(() => {
    if (!data?.canManage) return [];
    const known = new Set(
      data.items.flatMap((base) => base.draft.sources.map(areaKey)),
    );
    const unique = new Map(data.modules.map((item) => [areaKey(item), item]));
    return [...unique.values()].sort(
      (left, right) =>
        Number(known.has(areaKey(right))) - Number(known.has(areaKey(left))),
    );
  }, [data]);
  const filter = areaSearch.trim().toLocaleLowerCase();
  const matching = placements.filter((item) =>
    item.label.toLocaleLowerCase().includes(filter),
  );
  const unchecked = matching.filter((item) => !choices[areaKey(item)]);
  const unavailable = matching
    .filter((item) => {
      const choice = choices[areaKey(item)];
      return choice && 'failedAt' in choice;
    })
    .sort((left, right) => {
      const a = choices[areaKey(left)];
      const b = choices[areaKey(right)];
      return a && 'failedAt' in a && b && 'failedAt' in b ? a.failedAt - b.failedAt : 0;
    });
  const verified = matching.filter(
    (item) => verifiedModels(choices[areaKey(item)])?.length,
  );
  const area =
    verified.find((item) => areaKey(item) === pickedArea) ??
    (verified.length === 1 ? verified[0] : undefined);

  useEffect(() => {
    if (!batch.length || !data?.canManage) return;
    const controller = new AbortController();
    const { signal } = controller;
    let next = 0;
    const check = async () => {
      while (!signal.aborted && next < batch.length) {
        const selected = batch[next++]!;
        let result: Choice;
        try {
          const models = await client.candidates(selected, signal);
          result = { models: models.filter((model) => model.fields.length > 0) };
        } catch {
          result = { failedAt: Date.now() };
        }
        if (!signal.aborted)
          setChoices((current) => ({ ...current, [areaKey(selected)]: result }));
      }
    };
    void Promise.all(
      Array.from({ length: Math.min(concurrentOwnerReads, batch.length) }, check),
    ).then(() => {
      if (!signal.aborted) setBatch([]);
    });
    return () => controller.abort();
  }, [client, batch, data?.canManage]);

  if (!data)
    return readFailed ? (
      <Alert
        severity="warning"
        action={<Button onClick={() => setRefresh((value) => value + 1)}>Retry</Button>}
      >
        Knowledge bases could not be loaded.
      </Alert>
    ) : (
      <LinearProgress aria-label="Loading knowledge bases" />
    );

  const copy = data.copy;
  const nameValid = draft.name.trim().length > 0 && draft.name.trim().length <= 120;
  const canEdit =
    data.canManage && record?.state !== 'RETIRED' && record?.state !== 'BUILDING';
  const blocked = !!busy || !!failed || readFailed;
  const editorBlocked = blocked || !canEdit;
  const hasPriorApproval =
    record?.approvedRevision != null && record.state !== 'RETIRED';
  const sourceFieldsAvailable = draft.sources.every((source) => {
    const model = verifiedModels(choices[areaKey(source)])?.find(
      (item) => item.schemaName === source.schemaName,
    );
    return (
      !!model &&
      source.fields.every((name) => model.fields.some((field) => field.name === name))
    );
  });
  const hasInformation = draft.sources.length > 0 || hasPriorApproval;
  const dirty = !record || JSON.stringify(draft) !== JSON.stringify(record.draft);
  const editing = ['name', 'sources', 'review'].includes(view);
  const selectedModels = area && verifiedModels(choices[areaKey(area)]);
  const checking = batch.length > 0;
  const checkSavedAreas = (base?: KnowledgeBase) =>
    setBatch([
      ...new Map(
        (base?.draft.sources ?? []).map((source) => [areaKey(source), source]),
      ).values(),
    ]);
  const showSources = () => {
    if (!checking && !verified.length && unchecked.length)
      setBatch(unchecked.slice(0, discoveryBatchSize));
    setView('sources');
  };

  const open = (base?: KnowledgeBase) => {
    setRecord(base);
    setDraft(base?.draft ?? blank);
    setPickedArea('');
    setChoices({});
    setAreaSearch('');
    checkSavedAreas(base);
    setFailed(undefined);
    setNotice('');
    setView(base ? 'detail' : 'name');
  };

  const finish = (base: KnowledgeBase, message: string) => {
    setRecord(base);
    setDraft(base.draft);
    checkSavedAreas(base);
    setView('detail');
    setNotice(message);
    setRefresh((value) => value + 1);
  };

  const execute = async (action: BaseAction, operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(action);
    setFailed(undefined);
    setNotice('');
    try {
      await operation();
    } catch {
      setFailed(action);
    } finally {
      setBusy(undefined);
      setConfirmation(undefined);
    }
  };

  const checkStatus = () =>
    execute('checking', async () => {
      if (record) {
        const current = await client.get(record.code);
        setRecord(current);
        checkSavedAreas(current);
        if (!editing || !dirty || failed === 'preparing') setDraft(current.draft);
        if (failed === 'preparing' && current.approvedRevision != null)
          setView('detail');
      } else if (failed) {
        setView('list');
      }
      setRefresh((value) => value + 1);
    });

  const save = () =>
    execute('saving', async () => {
      finish(await client.save(draft, record), copy.saved);
    });

  const approve = () =>
    execute('preparing', async () => {
      const reviewed = record && !dirty ? record : await client.save(draft, record);
      setRecord(reviewed);
      setDraft(reviewed.draft);
      finish(await client.approve(reviewed), '');
    });

  const closeEditor = () => {
    setBatch([]);
    setView('list');
    setConfirmation(undefined);
    setFailed(undefined);
    setNotice('');
  };

  const confirm = () => {
    if (confirmation === 'leave') {
      closeEditor();
      return;
    }
    if (!record || !confirmation) return;
    if (confirmation === 'restore') {
      void execute('saving', async () => {
        finish(await client.restore(record), copy.saved);
      });
      return;
    }
    void execute('changing', async () => {
      finish(
        confirmation === 'retire'
          ? await client.retire(record)
          : await client.setEnabled(record, confirmation === 'activate'),
        '',
      );
    });
  };

  const chooseFields = (model: KnowledgeModel, fields: readonly string[]) => {
    if (!area) return;
    const source = {
      moduleName: area.moduleName,
      publication: area.publication,
      schemaName: model.schemaName,
    };
    const others = draft.sources.filter(
      (item) => sourceKey(item) !== sourceKey(source),
    );
    setDraft({
      ...draft,
      sources: fields.length
        ? [...others, { ...source, fields: [...fields].sort() }]
        : others,
    });
  };

  const removeSource = (source: KnowledgeSelection) =>
    setDraft({ ...draft, sources: draft.sources.filter((item) => item !== source) });

  const recordStatus = record && statusLabel(record, copy);
  const ready =
    record?.state === 'READY' && record.enabled && record.approvedSourceCount > 0;
  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{ gap: 2, justifyContent: 'space-between', alignItems: { sm: 'center' } }}
      >
        <Box>
          <Typography component="h1" variant="h4">
            {copy.title}
          </Typography>
          <Typography color="text.secondary">{copy.introduction}</Typography>
        </Box>
        {view === 'list' && data.canManage && (
          <Button variant="contained" disabled={blocked} onClick={() => open()}>
            {copy.create}
          </Button>
        )}
        {view !== 'list' && (
          <Button
            disabled={!!busy}
            sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
            onClick={() => {
              if (editing && dirty && (draft.name.trim() || draft.sources.length))
                setConfirmation('leave');
              else closeEditor();
            }}
          >
            {copy.close}
          </Button>
        )}
      </Stack>

      {(failed || readFailed) && (
        <Alert
          severity="warning"
          action={
            <Button onClick={() => void checkStatus()} disabled={!!busy}>
              {copy.reload}
            </Button>
          }
        >
          {copy.unconfirmed}
        </Alert>
      )}
      {busy && (
        <LinearProgress
          aria-label={
            busy === 'preparing'
              ? copy.buildingState
              : busy === 'saving'
                ? copy.save
                : copy.reload
          }
        />
      )}
      {busy === 'preparing' && <Alert severity="info">{copy.preparing}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}

      {view === 'list' && (
        <Paper variant="outlined">
          {!data.items.length ? (
            <Stack spacing={1} sx={{ p: 3 }}>
              <Typography variant="h6">{copy.empty}</Typography>
              {data.canManage && (
                <Typography color="text.secondary">{copy.emptyGuide}</Typography>
              )}
            </Stack>
          ) : (
            <List disablePadding>
              {data.items.map((base, index) => (
                <ListItemButton
                  key={base.code}
                  divider={index + 1 < data.items.length}
                  onClick={() => open(base)}
                >
                  <ListItemText
                    primary={base.draft.name}
                    secondary={countLabel(
                      copy.sourceCount,
                      base.approvedRevision == null
                        ? base.draft.sources.length
                        : base.approvedSourceCount,
                    )}
                  />
                  <Chip
                    size="small"
                    label={statusLabel(base, copy)}
                    color={
                      base.state === 'READY' && base.enabled && base.approvedSourceCount
                        ? 'success'
                        : 'default'
                    }
                  />
                </ListItemButton>
              ))}
            </List>
          )}
          {(page > 1 || data.mayHaveMore) && (
            <Stack direction="row" sx={{ gap: 1, px: 2, py: 1 }}>
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                {copy.previous}
              </Button>
              <Button disabled={!data.mayHaveMore} onClick={() => setPage(page + 1)}>
                {copy.next}
              </Button>
            </Stack>
          )}
        </Paper>
      )}

      {view === 'detail' && record && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2}>
            <Stack
              direction="row"
              sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
            >
              <Typography component="h2" variant="h5">
                {record.draft.name}
              </Typography>
              <Chip
                size="small"
                label={recordStatus}
                color={ready ? 'success' : 'default'}
              />
              {record.hasDraftChanges && record.state !== 'RETIRED' && (
                <Chip size="small" label={copy.changesWaiting} />
              )}
            </Stack>
            {record.state === 'BUILDING' && (
              <Alert severity="info">{copy.preparing}</Alert>
            )}
            {record.state === 'UNCONFIRMED' && (
              <Alert severity="warning">{copy.attention}</Alert>
            )}
            {ready && <Typography>{copy.ready}</Typography>}
            {hasPriorApproval && !record.enabled && (
              <Typography>{copy.paused}</Typography>
            )}
            <Typography variant="subtitle2">
              {countLabel(
                copy.sourceCount,
                record.approvedRevision == null
                  ? record.draft.sources.length
                  : record.approvedSourceCount,
              )}
            </Typography>
            {!record.hasDraftChanges && data.canManage && (
              <SelectionSummary
                sources={record.draft.sources}
                choices={choices}
                copy={copy}
              />
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
              {ready && conversationRoute && (
                <Button component={Link} to={conversationRoute} variant="contained">
                  {copy.tryCopilot}
                </Button>
              )}
              {canEdit && (
                <Button
                  variant={ready ? 'outlined' : 'contained'}
                  disabled={blocked}
                  onClick={() => setView('name')}
                >
                  {record.state === 'DRAFT' || record.hasDraftChanges
                    ? copy.reviewSaved
                    : copy.edit}
                </Button>
              )}
              {canEdit && !dirty && record.previousApprovedRevision != null && (
                <Button disabled={blocked} onClick={() => setConfirmation('restore')}>
                  {copy.restore}
                </Button>
              )}
              {data.canManage && hasPriorApproval && (
                <Button
                  disabled={blocked}
                  onClick={() =>
                    setConfirmation(record.enabled ? 'deactivate' : 'activate')
                  }
                >
                  {record.enabled ? copy.deactivate : copy.activate}
                </Button>
              )}
              <Button disabled={!!busy} onClick={() => void checkStatus()}>
                {copy.reload}
              </Button>
              {canEdit && (
                <Button
                  color="error"
                  disabled={blocked}
                  onClick={() => setConfirmation('retire')}
                >
                  {copy.retire}
                </Button>
              )}
            </Stack>
          </Stack>
        </Paper>
      )}

      {editing && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2.5}>
            <Stepper
              activeStep={view === 'name' ? 0 : view === 'sources' ? 1 : 2}
              alternativeLabel
            >
              {[copy.identityStep, copy.sourceStep, copy.reviewStep].map((label) => (
                <Step key={label}>
                  <StepLabel>{label}</StepLabel>
                </Step>
              ))}
            </Stepper>
            <Divider />
            {view === 'name' && (
              <TextField
                label={copy.name}
                value={draft.name}
                helperText={copy.nameHelp}
                autoFocus
                disabled={editorBlocked}
                slotProps={{ htmlInput: { maxLength: 120 } }}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            )}
            {view === 'sources' && (
              <Stack spacing={2}>
                <Typography>{copy.sourceGuide}</Typography>
                {placements.length > 1 && (
                  <TextField
                    label={copy.searchAreas}
                    value={areaSearch}
                    onChange={(event) => setAreaSearch(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 120 } }}
                  />
                )}
                {checking && <LinearProgress aria-label={copy.fields} />}
                {unchecked.length > 0 && (
                  <Button
                    disabled={checking || editorBlocked}
                    onClick={() => setBatch(unchecked.slice(0, discoveryBatchSize))}
                  >
                    {countLabel(
                      copy.checkAreas,
                      Math.min(unchecked.length, discoveryBatchSize),
                    )}
                  </Button>
                )}
                {unavailable.length > 0 && (
                  <Alert
                    severity="warning"
                    action={
                      <Button
                        disabled={checking || editorBlocked}
                        onClick={() =>
                          setBatch(unavailable.slice(0, discoveryBatchSize))
                        }
                      >
                        {copy.reload}
                      </Button>
                    }
                  >
                    {countLabel(copy.areasUnavailable, unavailable.length)}
                  </Alert>
                )}
                {!checking &&
                  !unchecked.length &&
                  !verified.length &&
                  !unavailable.length && (
                    <Alert severity="info">
                      {filter ? copy.noMatchingAreas : copy.noAreas}
                    </Alert>
                  )}
                {verified.length > 0 && (
                  <TextField
                    select
                    label={copy.area}
                    value={area ? areaKey(area) : ''}
                    disabled={editorBlocked}
                    onChange={(event) => setPickedArea(event.target.value)}
                  >
                    {verified.map((item) => (
                      <MenuItem key={areaKey(item)} value={areaKey(item)}>
                        {item.label} ·{' '}
                        {item.publication === 'ONLINE'
                          ? copy.publishedArea
                          : item.publication === 'STAGED'
                            ? copy.stagedArea
                            : copy.liveArea}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {selectedModels?.map((model) => {
                  const selected =
                    area &&
                    draft.sources.find(
                      (source) =>
                        areaKey(source) === areaKey(area) &&
                        source.schemaName === model.schemaName,
                    );
                  const fields = selected?.fields ?? [];
                  const all = model.fields.map((field) => field.name);
                  const allSelected =
                    fields.length === all.length &&
                    all.every((name) => fields.includes(name));
                  const disabled =
                    editorBlocked || (!selected && draft.sources.length >= 20);
                  return (
                    <Paper
                      variant="outlined"
                      key={model.schemaName}
                      role="group"
                      aria-label={model.label}
                      sx={{ px: 2, py: 1.5 }}
                    >
                      <Typography sx={{ fontWeight: 600 }}>{model.label}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {copy.fields}
                      </Typography>
                      <FormControlLabel
                        label={copy.allFields}
                        control={
                          <Checkbox
                            checked={allSelected}
                            indeterminate={
                              !allSelected && all.some((name) => fields.includes(name))
                            }
                            disabled={disabled}
                            onChange={(_event, checked) =>
                              chooseFields(model, checked ? all : [])
                            }
                          />
                        }
                      />
                      <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
                        {model.fields.map((field) => (
                          <FormControlLabel
                            key={field.name}
                            label={field.label}
                            control={
                              <Checkbox
                                checked={fields.includes(field.name)}
                                disabled={disabled}
                                onChange={(_event, checked) =>
                                  chooseFields(
                                    model,
                                    checked
                                      ? [...fields, field.name]
                                      : fields.filter((name) => name !== field.name),
                                  )
                                }
                              />
                            }
                          />
                        ))}
                      </Stack>
                    </Paper>
                  );
                })}
                {draft.sources.length > 0 && (
                  <>
                    <Typography component="h2" variant="h6">
                      {copy.selected}
                    </Typography>
                    <SelectionSummary
                      sources={draft.sources}
                      choices={choices}
                      copy={copy}
                      onRemove={editorBlocked ? undefined : removeSource}
                    />
                  </>
                )}
                {!hasInformation && (
                  <Typography color="text.secondary">{copy.sourceRequired}</Typography>
                )}
              </Stack>
            )}
            {view === 'review' && (
              <Stack spacing={2}>
                <Typography component="h2" variant="h5">
                  {draft.name}
                </Typography>
                <Typography>
                  {draft.sources.length ? copy.reviewGuide : copy.reviewEmpty}
                </Typography>
                {hasPriorApproval && !record.enabled && (
                  <Alert severity="info">{copy.reviewPaused}</Alert>
                )}
                {!sourceFieldsAvailable && (
                  <Alert severity="warning">{copy.unavailableDetails}</Alert>
                )}
                <SelectionSummary
                  sources={draft.sources}
                  choices={choices}
                  copy={copy}
                />
              </Stack>
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
              {view !== 'name' && (
                <Button
                  disabled={editorBlocked}
                  onClick={() => (view === 'review' ? showSources() : setView('name'))}
                >
                  {copy.back}
                </Button>
              )}
              {view !== 'review' && (
                <Button
                  variant="contained"
                  disabled={
                    blocked || !nameValid || (view === 'sources' && !hasInformation)
                  }
                  onClick={() => (view === 'name' ? showSources() : setView('review'))}
                >
                  {copy.continue}
                </Button>
              )}
              {view === 'review' && (
                <Button
                  variant="contained"
                  disabled={
                    blocked ||
                    !canEdit ||
                    !nameValid ||
                    !sourceFieldsAvailable ||
                    !hasInformation ||
                    record?.state === 'UNCONFIRMED'
                  }
                  onClick={() => void approve()}
                >
                  {copy.approve}
                </Button>
              )}
              <Button
                disabled={editorBlocked || !nameValid || !dirty}
                onClick={() => void save()}
              >
                {copy.save}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      <Dialog
        open={!!confirmation}
        onClose={() => {
          if (!busy) setConfirmation(undefined);
        }}
      >
        <DialogTitle>{confirmation && copy[confirmation]}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 600 }}>
            {confirmation === 'leave' ? draft.name : record?.draft.name}
          </Typography>
          <Typography>{confirmation && copy[`${confirmation}Guide`]} </Typography>
        </DialogContent>
        <DialogActions>
          <Button disabled={!!busy} onClick={() => setConfirmation(undefined)}>
            {copy.cancel}
          </Button>
          <Button disabled={!!busy} onClick={confirm}>
            {copy.confirm}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
