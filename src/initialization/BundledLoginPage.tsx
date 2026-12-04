import { useAxisLocalization } from '../localization/AxisLocalizationContext';
import { AxisMark } from '../app/shell/AxisMark';
import { InvitedEmployeeRegistrationLink } from '../auth/InvitedEmployeeRegistrationLink';
import {
  EMPLOYEE_RECOVERY_ROUTE,
  employeeAccessEntryTitle,
  usePublicEmployeeAccessEntry,
  type InvitedEmployeeRegistrationEntry,
} from '../auth/useInvitedEmployeeRegistrationEntry';
import type { AxisRuntimeConfig } from '../runtime/runtimeConfig';
import { Link, useLocation } from 'react-router';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useState, type FormEvent } from 'react';
import { getSignInErrorMessage } from '../app/recoveryState';

interface BundledLoginPageProps {
  readonly registrationEntry?: InvitedEmployeeRegistrationEntry | undefined;
  readonly recoveryRuntime?: AxisRuntimeConfig;
  readonly recoveryProfileBaseUrl?: string | undefined;
  readonly error?: string | undefined;
  readonly pending?: boolean;
  readonly enterpriseCode?: string;
  readonly onLogin: (
    loginId: string,
    password: string,
    enterpriseCode?: string,
  ) => void;
}

/** The first-run sign-in offers recovery only when its own Profile workspace is available. */
function EmployeeRecoveryLink({
  runtime,
  profileBaseUrl,
}: {
  runtime: AxisRuntimeConfig;
  profileBaseUrl: string;
}) {
  const location = useLocation();
  const { format } = useAxisLocalization();
  const entry = usePublicEmployeeAccessEntry({
    runtime,
    profileBaseUrl,
    available: true,
    enabled: true,
    scope: location.key,
    journey: 'recovery',
  });
  if (!entry) return null;
  return (
    <Button
      component={Link}
      to={EMPLOYEE_RECOVERY_ROUTE}
      variant="text"
      sx={{ alignSelf: 'flex-start' }}
    >
      {employeeAccessEntryTitle('recovery', entry.label, format)}
    </Button>
  );
}

/**
 * Minimal executable login fallback used only while CMS-delivered Axis login is unavailable.
 * It owns no configurable business content and submits credentials only to the existing Profile flow.
 */
export function BundledLoginPage({
  error,
  registrationEntry,
  recoveryRuntime,
  recoveryProfileBaseUrl,
  pending = false,
  enterpriseCode,
  onLogin,
}: BundledLoginPageProps) {
  const { format } = useAxisLocalization();
  const localizedField = (field: string, source: string) => {
    const key = `common.authentication.axisemployeeloginformcomponent.${field}`;
    const label = format(`${key}.source`, '') === source ? format(key, '') : '';
    return label || <span lang="en">{source}</span>;
  };
  const signIn = localizedField('submitlabel', 'Sign in');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [targetEnterprise, setTargetEnterprise] = useState(enterpriseCode ?? '');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!pending && loginId.trim() && password) {
      if (targetEnterprise.trim())
        onLogin(loginId.trim(), password, targetEnterprise.trim());
      else if (!enterpriseCode) onLogin(loginId.trim(), password);
    }
  };

  return (
    <Box
      component="main"
      sx={{
        alignItems: 'center',
        display: 'flex',
        justifyContent: 'center',
        minHeight: '100vh',
        p: 2,
      }}
    >
      <Paper
        aria-busy={pending}
        component="form"
        elevation={4}
        onSubmit={submit}
        sx={{ maxWidth: 420, p: 4, width: '100%' }}
      >
        <Stack spacing={3}>
          <AxisMark />
          <Box>
            <Typography component="h1" variant="h4">
              {signIn}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              {format('common.authentication.first-run.introduction', '') || (
                <span lang="en">Sign in with your employee account to continue.</span>
              )}
            </Typography>
          </Box>
          {error ? (
            <Alert severity="error">{getSignInErrorMessage(error)}</Alert>
          ) : null}
          <TextField
            autoComplete="off"
            disabled={pending}
            label={
              format('axis.context.enterprise-code', '') || (
                <span lang="en">Enterprise code</span>
              )
            }
            onChange={(event) => setTargetEnterprise(event.target.value)}
            required={Boolean(enterpriseCode)}
            slotProps={{
              htmlInput: {
                maxLength: 128,
                pattern: String.raw`[A-Za-z0-9][A-Za-z0-9._\-]{0,127}`,
              },
            }}
            value={targetEnterprise}
          />
          <TextField
            autoComplete="username"
            autoFocus
            label={
              format('common.authentication.first-run.login-id', '') || (
                <span lang="en">Login ID</span>
              )
            }
            onChange={(event) => setLoginId(event.target.value)}
            required
            value={loginId}
          />
          <TextField
            autoComplete="current-password"
            label={localizedField('passwordlabel', 'Password')}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <Button
            disabled={pending || !loginId.trim() || !password}
            startIcon={
              pending ? (
                <CircularProgress aria-hidden="true" color="inherit" size={18} />
              ) : undefined
            }
            type="submit"
            variant="contained"
          >
            {signIn}
          </Button>
          {!pending && recoveryRuntime && recoveryProfileBaseUrl ? (
            <EmployeeRecoveryLink
              runtime={recoveryRuntime}
              profileBaseUrl={recoveryProfileBaseUrl}
            />
          ) : null}
          <InvitedEmployeeRegistrationLink
            entry={registrationEntry}
            pending={pending}
          />
        </Stack>
      </Paper>
    </Box>
  );
}
