/** @file Reviewed Cron activation and original-command recovery, with no automatic replay. */
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { AxisModuleConnection } from '../../bootstrap/publicBootstrap';
import { BackendWorkspaceHttpError } from '../../app/backendWorkspaceClient';
import { ShellIcon } from '../../app/shell/ShellIcon';
import type { CronJobClientConfiguration } from './api/cronJobClient';
import {
  parseScheduleLifecycleReceipt,
  parseScheduleLifecycleReview,
  scheduleLifecycleRequest,
  type ScheduleLifecycleCapability,
  type ScheduleLifecycleReceipt,
  type ScheduleLifecycleReview,
} from './api/cronScheduleDraftClient';

interface Props {
  readonly connection: AxisModuleConnection;
  readonly configuration: CronJobClientConfiguration;
  readonly capability: ScheduleLifecycleCapability;
  readonly initialCode?: string;
  readonly onChanged?: () => void;
  readonly onPendingChange?: (pending: boolean) => void;
  readonly commandsBlocked?: boolean;
  readonly controlId?: string;
  readonly selectionLabel?: string | undefined;
}
/** The parent session remounts on scope changes; this component only acts on explicitly inspected identities. */
export function CronScheduleLifecyclePanel({
  connection,
  configuration,
  capability,
  initialCode = '',
  onChanged,
  onPendingChange,
  commandsBlocked = false,
  controlId,
  selectionLabel,
}: Props) {
  const [code, setCode] = useState(initialCode);
  const [receipt, setReceipt] = useState<ScheduleLifecycleReceipt>();
  const [review, setReview] = useState<ScheduleLifecycleReview>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [failure, setFailure] = useState<'unverifiedReview' | 'unavailable'>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    onPendingChange?.(busy || unknown);
    return () => onPendingChange?.(false);
  }, [busy, unknown, onPendingChange]);
  const copy = capability.presentation;
  /** Freezes the original identity before dispatch; response loss only exposes inspection/reconciliation. */
  async function send(
    operation: 'inspect' | 'preview' | 'execute' | 'reconcile',
    intent?: 'ACTIVATE' | 'DEACTIVATE',
  ) {
    if (
      pending.current ||
      !code ||
      (commandsBlocked &&
        (operation === 'preview' || operation === 'execute') &&
        (intent || review?.intent) !== 'DEACTIVATE') ||
      (operation === 'execute' &&
        (!confirmed || !review || (unknown && review.intent !== 'DEACTIVATE'))) ||
      ((operation === 'preview' || operation === 'reconcile') && !receipt)
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setFailure(undefined);
    setConfirmed(false);
    if (operation === 'execute') setUnknown(true);
    if (operation === 'preview') setReview(undefined);
    try {
      const body =
        operation === 'inspect'
          ? { code }
          : operation === 'execute'
            ? {
                code,
                expectedRevision: review!.revision,
                intent: review!.intent,
                reviewDigest: review!.reviewDigest,
                confirmed: true,
              }
            : {
                code,
                expectedRevision: receipt!.revision,
                ...(operation === 'preview' ? { intent } : {}),
              };
      const value = await scheduleLifecycleRequest(
        connection,
        configuration,
        operation,
        body,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (operation === 'preview' && intent)
        setReview(
          parseScheduleLifecycleReview(
            value,
            { code, revision: receipt!.revision, intent },
            configuration.enterpriseCode,
          ),
        );
      else {
        const next = parseScheduleLifecycleReceipt(
          value,
          code,
          configuration.enterpriseCode,
        );
        if (
          operation === 'execute' &&
          (next.revision !== review!.revision + 1 ||
            next.reviewDigest !== review!.reviewDigest ||
            next.intent !== review!.intent)
        )
          throw new Error('Changed original command');
        setReceipt(next);
        setUnknown(next.state === 'OUTCOME_UNKNOWN');
        setReview(undefined);
        if (operation !== 'inspect') onChanged?.();
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const unverifiedFirstInspection =
          operation === 'inspect' &&
          !unknown &&
          !receipt &&
          error instanceof BackendWorkspaceHttpError &&
          error.status === 409 &&
          error.code === 'ERR_JOB_00011';
        setFailure(unverifiedFirstInspection ? 'unverifiedReview' : 'unavailable');
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <Stack
      component="section"
      id={controlId}
      tabIndex={controlId ? -1 : undefined}
      spacing={2}
      sx={{ py: 2, minWidth: 0, scrollMarginTop: 96 }}
    >
      <Typography component="h3" variant="h5">
        {copy.title}
      </Typography>
      {selectionLabel && code === initialCode ? (
        <Typography component="p" variant="subtitle1" sx={{ overflowWrap: 'anywhere' }}>
          {selectionLabel}
        </Typography>
      ) : null}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField
          label={copy.code}
          value={code}
          disabled={busy || unknown || commandsBlocked}
          onChange={(event) => {
            setCode(event.target.value);
            setFailure(undefined);
            setReceipt(undefined);
            setReview(undefined);
            setConfirmed(false);
          }}
          slotProps={{ htmlInput: { maxLength: 128 } }}
          sx={{ flex: 1 }}
        />
        <Button
          startIcon={<ShellIcon name="search" />}
          disabled={busy || !code}
          onClick={() => void send('inspect')}
        >
          {copy.inspect}
        </Button>
      </Stack>
      {receipt || unknown ? (
        <Alert severity={unknown ? 'warning' : 'info'}>
          {copy[unknown ? 'OUTCOME_UNKNOWN' : receipt!.state]}
        </Alert>
      ) : null}
      {!unknown && receipt?.timing && capability.timingPresentation ? (
        <Stack spacing={0.5}>
          <Typography variant="body2">
            {capability.timingPresentation.expression}{' '}
            <code>{receipt.timing.expression}</code>
          </Typography>
          <Typography variant="body2">
            {capability.timingPresentation.timeZone} {receipt.timing.timeZone}
          </Typography>
          <Typography variant="body2">
            {receipt.timing.nextRunAt ? (
              <>
                {capability.timingPresentation.nextRun}{' '}
                <time dateTime={receipt.timing.nextRunAt}>
                  {receipt.timing.nextRunAt
                    .replace('T', ' ')
                    .replace(/\.\d{3}Z$/, ' UTC')}
                </time>
                {'. '}
                {capability.timingPresentation.nextRunMeaning}
              </>
            ) : receipt.state === 'INACTIVE' || receipt.state === 'SAVED_INACTIVE' ? (
              capability.timingPresentation.noNextRun
            ) : (
              capability.timingPresentation.nextRunUnknown
            )}
          </Typography>
        </Stack>
      ) : null}
      {failure === 'unverifiedReview' ? (
        <Alert severity="info">
          Cron could not verify a reviewed schedule for this job under your account. You
          can check the job definition in the schedule list.
        </Alert>
      ) : failure === 'unavailable' ? (
        <Alert severity="error">{copy.failed}</Alert>
      ) : null}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        {receipt &&
        !unknown &&
        receipt.state !== 'ACTIVE' &&
        capability.activationEnabled ? (
          <Button
            startIcon={<ShellIcon name="approve" />}
            disabled={busy || commandsBlocked}
            onClick={() => void send('preview', 'ACTIVATE')}
          >
            {copy.activate}
          </Button>
        ) : null}
        {receipt &&
        (receipt.state === 'ACTIVE' ||
          (receipt.state === 'OUTCOME_UNKNOWN' && receipt.intent === 'ACTIVATE')) ? (
          <Button disabled={busy} onClick={() => void send('preview', 'DEACTIVATE')}>
            {copy.deactivate}
          </Button>
        ) : null}
        {receipt?.state === 'OUTCOME_UNKNOWN' ? (
          <Button
            startIcon={<ShellIcon name="search" />}
            disabled={busy}
            onClick={() => void send('reconcile')}
          >
            {copy.reconcile}
          </Button>
        ) : null}
      </Stack>
      {review ? (
        <Stack spacing={1} sx={{ borderLeft: 3, borderColor: 'divider', pl: 2 }}>
          <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>
            {review.intent === 'ACTIVATE' ? copy.activate : copy.deactivate}:{' '}
            {review.code}
          </Typography>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {copy.reference}: {review.reviewDigest}
          </Typography>
          <FormControlLabel
            control={
              <Checkbox
                checked={confirmed}
                disabled={busy}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
            }
            label={copy.confirm}
          />
          <Box>
            <Button
              variant="contained"
              startIcon={<ShellIcon name="approve" />}
              disabled={
                busy ||
                !confirmed ||
                (unknown && review.intent !== 'DEACTIVATE') ||
                (commandsBlocked && review.intent !== 'DEACTIVATE')
              }
              onClick={() => void send('execute')}
            >
              {copy.execute}
            </Button>
          </Box>
        </Stack>
      ) : null}
    </Stack>
  );
}
