/** @file Allows authorised administrators to adopt existing sources without showing review tokens. */
import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import type { KnowledgeBaseClient, KnowledgeBaseCopy } from './api/knowledgeBaseClient';

/** Keeps the existing scope, preview and approval flow inside Copilot's Knowledge sources. */
export function KnowledgeSourceAdoptionPanel({
  client,
  onAdopted,
}: {
  readonly client: KnowledgeBaseClient;
  readonly onAdopted: () => void;
}) {
  const [copy, setCopy] = useState<KnowledgeBaseCopy>();
  const [receipt, setReceipt] =
    useState<Awaited<ReturnType<KnowledgeBaseClient['reviewMigration']>>>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void client.list(1, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted)
          setCopy(result.canMigrate ? result.copy : undefined);
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [client]);

  if (!copy) return null;
  const inspect = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const reviewed = await client.reviewMigration();
      setReceipt(reviewed);
      setOpen(reviewed.state === 'AVAILABLE');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const adopt = async () => {
    if (!receipt || !open || busy) return;
    setBusy(true);
    try {
      setReceipt(await client.adoptMigration(receipt.digest));
      onAdopted();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack sx={{ alignItems: 'flex-start' }} spacing={1}>
        <Button variant="outlined" disabled={busy} onClick={() => void inspect()}>
          {copy.migration}
        </Button>
        {failed && <Alert severity="warning">{copy.unconfirmed}</Alert>}
        {receipt?.state === 'MIGRATED' && (
          <Alert severity="success">{copy.migrationComplete}</Alert>
        )}
        {receipt?.state === 'EMPTY' && <Typography>{copy.migrationEmpty}</Typography>}
      </Stack>
      <Dialog
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
      >
        <DialogTitle>{copy.adopt}</DialogTitle>
        <DialogContent>
          {copy.migrationCount.replace('{count}', String(receipt?.count ?? 0))}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            {copy.cancel}
          </Button>
          <Button disabled={busy} onClick={() => void adopt()}>
            {copy.confirm}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
