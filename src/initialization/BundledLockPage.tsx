import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useState, type FormEvent } from 'react';

import { AxisMark } from '../app/shell/AxisMark';
import { getUnlockErrorMessage } from '../app/recoveryState';

/** Static recovery presentation for a locked employee when the managed lock page cannot be delivered. */
export function BundledLockPage({
  error,
  message,
  pending,
  onUnlock,
  onSignOut,
}: {
  readonly error?: string | undefined;
  readonly message?: string | undefined;
  readonly pending: boolean;
  readonly onUnlock: (password: string) => void;
  readonly onSignOut: () => void;
}) {
  const [password, setPassword] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending || !password) return;
    onUnlock(password);
    setPassword('');
  };
  return (
    <Stack
      component="main"
      sx={{ alignItems: 'center', justifyContent: 'center', minHeight: '100vh', p: 2 }}
    >
      <Paper
        component="form"
        aria-busy={pending}
        elevation={4}
        onSubmit={submit}
        sx={{ maxWidth: 420, p: 4, width: '100%' }}
      >
        <Stack spacing={3}>
          <AxisMark />
          <Typography component="h1" variant="h4" lang="en">
            Your workspace is locked
          </Typography>
          {message ? (
            <Alert role="status" severity="info">
              {message}
            </Alert>
          ) : (
            <Typography lang="en">Enter your password to continue.</Typography>
          )}
          {error && <Alert severity="error">{getUnlockErrorMessage(error)}</Alert>}
          <TextField
            autoComplete="current-password"
            autoFocus
            disabled={pending}
            label={<span lang="en">Password</span>}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <Button
            type="submit"
            lang="en"
            variant="contained"
            disabled={pending || !password}
          >
            Unlock
          </Button>
          <Button
            type="button"
            lang="en"
            disabled={pending}
            onClick={() => onSignOut()}
          >
            Sign out
          </Button>
        </Stack>
      </Paper>
    </Stack>
  );
}
