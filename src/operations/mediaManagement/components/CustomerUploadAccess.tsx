/** @owner media · Inspect and change customer intake on the signed Enterprise's Staged Media receiver. */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../../shared/operationalOwnerClient';
import { selectMediaAuthoringConnection } from '../mediaAuthoringAuthority';

type Path = 'customerUpload' | 'delegatedCustomerUpload';
interface Decision {
  canChange: boolean;
  enabled: boolean;
  revision: number;
  expectedCode: string;
  scopeCode: Path;
  enterpriseCode: string;
}

/** Only a confirmed read or exact write acknowledgement may offer the next change. */
async function decision(
  config: OperationalOwnerConfiguration,
  path: Path,
  current?: Decision,
  reason?: string,
) {
  if (current && current.canChange !== true)
    throw Error('Upload access could not be changed.');
  const body = current
    ? {
        expectedRevision: current.revision,
        expectedCode: current.expectedCode,
        enabled: !current.enabled,
        reason,
      }
    : undefined;
  const row = await invokeOperationalOwner<Decision>(
    config,
    'media',
    '/customer-upload-access/' + path,
    body,
    body ? 'POST' : 'GET',
  );
  if (
    row?.scopeCode !== path ||
    row.enterpriseCode !== config.enterpriseCode ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 0 ||
    typeof row.enabled !== 'boolean' ||
    typeof row.expectedCode !== 'string' ||
    !/^operation-[a-f0-9]{64}$/.test(row.expectedCode) ||
    (body &&
      (row.expectedCode !== body.expectedCode ||
        row.enabled !== body.enabled ||
        row.revision !== body.expectedRevision + 1))
  ) {
    throw Error('Upload access could not be confirmed.');
  }
  return row;
}

/** No access change is retried. A lost response requires a new read. */
function IntakePath({
  config,
  path,
  label,
}: {
  config: OperationalOwnerConfiguration;
  path: Path;
  label: string;
}) {
  const [reason, setReason] = useState('');
  const action = useMutation({
    mutationFn: (current: Decision | undefined) =>
      decision(config, path, current, reason.trim()),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    onSuccess: () => setReason(''),
  });
  const current = action.isSuccess ? action.data : undefined;
  return (
    <Stack spacing={1}>
      <Typography component="h4" variant="subtitle1">
        {label}
      </Typography>
      {action.isError ? (
        <Alert severity="warning">
          Access could not be confirmed. Check your permissions and review the current
          setting before making a change.
        </Alert>
      ) : null}
      {current ? (
        <>
          <Typography>{current.enabled ? 'Allowed' : 'Blocked'}</Typography>
          {current.canChange === true ? (
            <>
              <TextField
                size="small"
                label={'Reason for changing ' + label.toLowerCase()}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <Button
                color={current.enabled ? 'warning' : 'primary'}
                disabled={!reason.trim() || reason.trim().length > 1000}
                onClick={() => action.mutate(current)}
              >
                {(current.enabled ? 'Block ' : 'Allow ') + label.toLowerCase()}
              </Button>
            </>
          ) : null}
        </>
      ) : null}
      <Button disabled={action.isPending} onClick={() => action.mutate(undefined)}>
        {'Check ' + label.toLowerCase()}
      </Button>
    </Stack>
  );
}

/** The containing workspace resets on a change of signed session, receiver or Enterprise. */
export function CustomerUploadAccess(config: OperationalOwnerConfiguration) {
  const source = selectMediaAuthoringConnection(config.bootstrap);
  if (
    !source?.endpoint ||
    source.runtimeRole?.publication !== 'STAGED' ||
    !source.runtimeRole.code
  )
    return null;
  const ownerSelector = {
    instanceId: source.instanceId,
    environment: source.environment,
    runtimeRoleCode: source.runtimeRole.code,
    publicationRole: 'STAGED',
  };
  const selected = { ...config, ownerSelector };
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Typography component="h3" variant="h6">
          Customer photo access for {config.enterpriseCode}
        </Typography>
        <Typography variant="body2">
          Administrators can change how customers submit new photos. Each choice is
          independent. Existing photos stay in the library.
        </Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
          <IntakePath
            config={selected}
            path="customerUpload"
            label="Direct customer uploads"
          />
          <IntakePath
            config={selected}
            path="delegatedCustomerUpload"
            label="Service uploads on behalf of customers"
          />
        </Stack>
      </Stack>
    </Paper>
  );
}
