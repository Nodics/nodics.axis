/**
 * @module axis/operations/enterprise/ApplicationAccess
 * @owner profile
 * @layer presentation
 * @description Review one application's existing Profile registration or sign-in selection in Enterprise administration.
 * @override Keep the acting Enterprise separate and confirm the inspected revision through the original Profile command.
 */
import { useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { AxisAuthenticatedBootstrap } from '../../bootstrap/publicBootstrap';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import { invokeOperationalOwner } from '../shared/operationalOwnerClient';

type State = {
  applicationCode: string;
  enterpriseCode: string;
  current: null | {
    active: boolean;
    revision: number;
    endpointCodes?: string[];
    credentialReference?: string;
  };
  sites?: { code: string; origin: string }[];
  available?: boolean;
};
type EnrollmentStatus = {
  applicationCode: string;
  enterpriseCode: string;
  readOnly: true;
  active: boolean;
};
type Props = {
  target: string;
  bootstrap: AxisAuthenticatedBootstrap;
  runtime: AxisRuntimeConfig;
  accessToken: string;
};

/** A change always starts with a fresh owner read and has no automatic retry. */
export function ApplicationAccess({ target, bootstrap, runtime, accessToken }: Props) {
  const [kind, choose] = useState('browser-signup');
  const [application, select] = useState('');
  const [state, show] = useState<State>();
  const [sites, setSites] = useState<string[]>([]);
  const [slot, setSlot] = useState('');
  const [pending, setPending] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [message, report] = useState('');
  const signup = kind === 'browser-signup';
  const applicationCode = application.trim();
  const reset = () => {
    show(undefined);
    setPending(undefined);
    setSlot('');
    setSites([]);
    report('');
  };
  async function call(save: boolean) {
    if (busy || (save && (!state || pending === undefined))) return;
    setBusy(true);
    const payload = { applicationCode, enterpriseCode: target };
    const api = <T,>(operation: string, body: unknown) =>
      invokeOperationalOwner<T>(
        {
          bootstrap,
          accessToken,
          enterpriseCode: runtime.enterpriseCode,
          timeoutMs: runtime.requestTimeoutMs,
        },
        'profile',
        '/identity/' + kind + '/' + operation,
        body,
        'POST',
      );
    try {
      reset();
      if (save) {
        const updated = await api<NonNullable<State['current']> & typeof payload>(
          'configure',
          {
            ...payload,
            expectedRevision: state?.current?.revision ?? null,
            active: pending,
            ...(pending && signup && { endpointCodes: sites }),
            ...(pending && !signup && { credentialReference: slot.trim() }),
          },
        );
        if (
          updated?.active !== pending ||
          updated.applicationCode !== applicationCode ||
          updated.enterpriseCode !== target ||
          updated.revision !== (state?.current?.revision ?? 0) + 1
        )
          throw Error();
        report(
          'Profile confirmed the change. Inspect again to see the current selection.',
        );
        return;
      }
      const result = await api<State | EnrollmentStatus>('inspect', {
        ...payload,
        includeChoices: true,
      });
      if ('readOnly' in result) {
        if (
          signup ||
          result.readOnly !== true ||
          result.applicationCode !== applicationCode ||
          result.enterpriseCode !== runtime.enterpriseCode ||
          target !== runtime.enterpriseCode ||
          typeof result.active !== 'boolean'
        )
          throw Error();
        report(
          result.active
            ? 'Telegram sign-in is enabled for your Enterprise.'
            : 'Telegram sign-in is unavailable for your Enterprise.',
        );
        return;
      }
      if (
        result?.enterpriseCode !== target ||
        result.applicationCode !== applicationCode ||
        (signup
          ? !Array.isArray(result.sites)
          : typeof result.available !== 'boolean') ||
        (result.current !== null &&
          (!Number.isSafeInteger(result.current?.revision) ||
            result.current.revision < 1 ||
            typeof result.current.active !== 'boolean'))
      )
        throw Error();
      show(result);
      setSites(result.current?.endpointCodes ?? []);
      setSlot(result.current?.credentialReference ?? '');
    } catch {
      report(
        save
          ? 'The change is unconfirmed. Inspect Profile before trying again.'
          : 'Profile could not verify this selection. Check your access and application.',
      );
    } finally {
      setBusy(false);
    }
  }
  const available = signup
    ? sites.length > 0 &&
      sites.every((code) => state?.sites?.some((s) => s.code === code))
    : state?.available && !!slot.trim() && !state.current?.active;
  return (
    <Stack spacing={2}>
      <Typography variant="h6">Customer access for {target}</Typography>
      <TextField
        select
        label="Access"
        value={kind}
        disabled={busy}
        onChange={(e) => {
          reset();
          choose(e.target.value);
        }}
      >
        <MenuItem value="browser-signup">Browser registration</MenuItem>
        <MenuItem value="external-applications">Telegram sign-in</MenuItem>
      </TextField>
      <TextField
        label="Application code"
        value={application}
        disabled={busy}
        onChange={(e) => {
          reset();
          select(e.target.value);
        }}
      />
      <Button disabled={busy || !applicationCode} onClick={() => void call(false)}>
        Inspect access
      </Button>
      {message && (
        <Alert
          severity={
            message.startsWith('Telegram')
              ? 'info'
              : message.startsWith('Profile confirmed')
                ? 'success'
                : 'warning'
          }
        >
          {message}
        </Alert>
      )}
      {state && (
        <>
          <Typography>
            {state.current
              ? state.current.active
                ? 'Active'
                : 'Suspended'
              : 'No enrollment'}
          </Typography>
          {signup ? (
            <>
              <Typography>
                Currently selected sites:{' '}
                {state.current?.endpointCodes?.join(', ') || 'None'}
              </Typography>
              {state.sites?.map((site) => (
                <FormControlLabel
                  key={site.code}
                  label={site.origin}
                  control={
                    <Checkbox
                      checked={sites.includes(site.code)}
                      disabled={pending !== undefined}
                      onChange={(_, on) =>
                        setSites(
                          on
                            ? [...sites, site.code]
                            : sites.filter((code) => code !== site.code),
                        )
                      }
                    />
                  }
                />
              ))}
              {sites.some((code) => !state.sites?.some((s) => s.code === code)) && (
                <Button
                  disabled={pending !== undefined}
                  onClick={() =>
                    setSites(
                      sites.filter((code) => state.sites?.some((s) => s.code === code)),
                    )
                  }
                >
                  Clear unavailable sites
                </Button>
              )}
            </>
          ) : (
            <TextField
              label="Credential reference"
              helperText="Enter the registered name only. Never enter a bot token."
              disabled={!!state.current || pending !== undefined}
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
            />
          )}
          {pending === undefined ? (
            <>
              <Button disabled={!available} onClick={() => setPending(true)}>
                Review activation
              </Button>
              {state.current?.active && (
                <Button onClick={() => setPending(false)}>Review suspension</Button>
              )}
            </>
          ) : (
            <>
              <Alert severity="warning">
                {pending ? 'Activate' : 'Suspend'}{' '}
                {signup ? 'registration' : 'Telegram sign-in'} for {applicationCode} in{' '}
                {target}?
              </Alert>
              <Button onClick={() => void call(true)}>Confirm change</Button>
              <Button onClick={() => setPending(undefined)}>Cancel</Button>
            </>
          )}
        </>
      )}
    </Stack>
  );
}
