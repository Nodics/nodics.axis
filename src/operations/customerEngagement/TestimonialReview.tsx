/** Testimonial owns private wording and consent. Axis exposes only the current employee's discovered review step. */
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../shared/operationalOwnerClient';

type Candidate = { candidateCode: string; capturedAt: string };
type Edition = {
  candidateCode: string;
  enterpriseCode: string;
  originalText: string;
  materialRelationship: string;
  version: number;
  status: string;
  editorialText?: string;
  attribution?: string;
  channel?: string;
  region?: string;
  locale?: string;
  expiresAt?: string;
  versionCode?: string;
  digest?: string;
  mediaAllowed?: boolean;
  likenessAllowed?: boolean;
  decision?: string;
  projectionCode?: string;
};
const candidateCode = /^testimonial-[a-f0-9]{64}$/;
const root = '/operator/testimonials';

function checked(value: Edition, code: string, enterprise: string) {
  if (
    !value ||
    value.candidateCode !== code ||
    value.enterpriseCode !== enterprise ||
    typeof value.originalText !== 'string' ||
    typeof value.materialRelationship !== 'string' ||
    !Number.isSafeInteger(value.version) ||
    value.version < 0 ||
    (value.version === 0
      ? value.status !== 'CANDIDATE'
      : ![
          'PENDING_CUSTOMER_CONFIRMATION',
          'REJECTED',
          'CUSTOMER_CONFIRMED',
          'APPROVED',
        ].includes(value.status) ||
        ![
          value.editorialText,
          value.locale,
          value.attribution,
          value.channel,
          value.region,
          value.digest,
          value.versionCode,
          value.expiresAt,
        ].every((v) => typeof v === 'string' && v.trim()) ||
        !Number.isFinite(Date.parse(value.expiresAt!)) ||
        value.mediaAllowed !== false ||
        value.likenessAllowed !== false)
  )
    throw new Error('Review unavailable');
  return value;
}

/** Private review is never cached or put in the URL. Only the selected, scoped original reaches this view. */
export function TestimonialReview({
  configuration,
  view,
  locale,
}: {
  readonly configuration: OperationalOwnerConfiguration;
  readonly view: string;
  readonly locale: string;
}) {
  const [items, setItems] = useState<Candidate[]>([]);
  const [current, setCurrent] = useState<Edition>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState(false);
  const running = useRef(false);
  const generation = useRef(0);
  const { accessToken, enterpriseCode, bootstrap } = configuration;
  useEffect(() => {
    setCurrent(undefined);
    setItems([]);
    setMessage('');
    setBusy(false);
    running.current = false;
    const epoch = generation;
    return () => {
      epoch.current++;
    };
  }, [accessToken, enterpriseCode, bootstrap, view]);
  const call = <T,>(path: string, body?: unknown) =>
    invokeOperationalOwner<T>(
      configuration,
      'engagementApi',
      root + path,
      body,
      undefined,
      { correlate: true },
    );
  async function request(run: () => Promise<() => void>, writing = false) {
    if (running.current) return;
    const id = generation.current;
    running.current = true;
    setBusy(true);
    setFailure(false);
    setMessage('');
    try {
      const done = await run();
      if (id === generation.current) done();
    } catch {
      if (id === generation.current) {
        setCurrent(undefined);
        setFailure(true);
        setMessage(
          writing
            ? 'The result is unconfirmed. Open the submission again to check its current decision.'
            : 'The private review could not be loaded. Check your access and try again.',
        );
      }
    } finally {
      if (id === generation.current) {
        running.current = false;
        setBusy(false);
      }
    }
  }
  function list(after?: string) {
    void request(async () => {
      const rows = await call<Candidate[]>(
        after ? '?after=' + encodeURIComponent(after) : '',
      );
      if (
        !Array.isArray(rows) ||
        rows.some(
          (item) =>
            !candidateCode.test(item.candidateCode) ||
            !Number.isFinite(Date.parse(item.capturedAt)),
        )
      )
        throw new Error();
      return () => {
        setCurrent(undefined);
        if (rows.length || !after) setItems(rows);
        if (!rows.length)
          setMessage(
            after
              ? 'No further submissions.'
              : 'There are no signed submissions for this Enterprise.',
          );
      };
    });
  }
  function open(code: string) {
    setCurrent(undefined);
    void request(async () => {
      const value = checked(await call<Edition>('/' + code), code, enterpriseCode);
      return () => setCurrent(value);
    });
  }
  function propose(data: FormData) {
    if (!current || view !== 'testimonial-editorial') return;
    const field = (name: string) => {
      const value = data.get(name);
      if (typeof value !== 'string') throw new Error('Enter text for this field.');
      return value.trim();
    };
    void request(async () => {
      const input = {
        previousVersion: current.version,
        editorialText: field('quote'),
        locale: field('locale'),
        channel: field('channel'),
        region: field('region'),
        attribution: field('attribution'),
        expiresAt: new Date(field('expires')).toISOString(),
      };
      const value = checked(
        await call<Edition>('/' + current.candidateCode + '/propose', input),
        current.candidateCode,
        enterpriseCode,
      );
      if (
        value.version !== current.version + 1 ||
        value.status !== 'PENDING_CUSTOMER_CONFIRMATION' ||
        value.editorialText !== input.editorialText ||
        value.locale !== input.locale ||
        value.channel !== input.channel ||
        value.region !== input.region ||
        value.attribution !== input.attribution ||
        value.expiresAt !== input.expiresAt
      )
        throw new Error();
      return () => {
        setCurrent(value);
        setMessage('The proposed quote is ready for the participant to review.');
      };
    }, true);
  }
  const eligible =
    current &&
    current.decision === 'GRANTED' &&
    ['CUSTOMER_CONFIRMED', 'APPROVED'].includes(current.status) &&
    Date.parse(current.expiresAt!) > Date.now();
  function approve() {
    if (!current || view !== 'testimonial-approval' || !eligible) return;
    void request(async () => {
      const { versionCode, digest } = current;
      const value = checked(
        await call<Edition>('/' + current.candidateCode + '/approve', {
          versionCode,
          digest,
        }),
        current.candidateCode,
        enterpriseCode,
      );
      if (
        value.status !== 'APPROVED' ||
        value.digest !== digest ||
        value.versionCode !== versionCode ||
        !value.projectionCode
      )
        throw new Error();
      return () => {
        setCurrent({ ...value, decision: 'GRANTED' });
        setMessage('Preview confirmed. Publishing requires a separate decision.');
      };
    }, true);
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Typography variant="h6">Private testimonial review</Typography>
        <Typography>
          Choose a signed submission from this Enterprise. A guest submission cannot
          establish permission to publish.
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button disabled={busy} onClick={() => list()}>
            Load submissions
          </Button>
          {items.length > 0 && (
            <Button disabled={busy} onClick={() => list(items.at(-1)?.candidateCode)}>
              Next submissions
            </Button>
          )}
        </Stack>
        {items.map((item) => (
          <Button
            disabled={busy}
            key={item.candidateCode}
            onClick={() => open(item.candidateCode)}
          >
            Open submission from {new Date(item.capturedAt).toLocaleString()} ·{' '}
            {item.candidateCode.slice(-8)}
          </Button>
        ))}
        {message && <Alert severity={failure ? 'warning' : 'info'}>{message}</Alert>}
        {current && (
          <Stack spacing={1.5} key={current.candidateCode + String(current.version)}>
            <Typography variant="subtitle1">Original submission</Typography>
            <Typography>{current.originalText}</Typography>
            {current.materialRelationship && (
              <Typography>Disclosure · {current.materialRelationship}</Typography>
            )}
            {current.version > 0 && (
              <>
                <Typography variant="subtitle1">Edition {current.version}</Typography>
                <Typography>{current.editorialText}</Typography>
                <Typography>
                  {current.attribution} · {current.locale} · {current.channel} ·{' '}
                  {current.region}
                </Typography>
                <Typography>
                  Text only. No likeness or image rights. Expires{' '}
                  {new Date(current.expiresAt!).toLocaleString()}.
                </Typography>
                <Alert severity={eligible ? 'success' : 'info'}>
                  {current.decision === 'WITHDRAWN'
                    ? 'Permission withdrawn.'
                    : current.decision === 'DENIED'
                      ? 'Permission declined.'
                      : Date.parse(current.expiresAt!) <= Date.now()
                        ? 'This edition has expired.'
                        : eligible
                          ? 'The participant confirmed this edition.'
                          : 'Participant confirmation is outstanding.'}
                </Alert>
              </>
            )}
            {view === 'testimonial-editorial' && (
              <Stack
                component="form"
                spacing={1.5}
                onSubmit={(event) => {
                  event.preventDefault();
                  propose(new FormData(event.currentTarget));
                }}
              >
                <Typography>
                  Each change requires a new participant decision. Choose one channel
                  and one region.
                </Typography>
                <TextField
                  required
                  multiline
                  label="Proposed quote"
                  name="quote"
                  defaultValue={current.editorialText ?? current.originalText}
                />
                <TextField
                  required
                  label="Public credit"
                  name="attribution"
                  defaultValue={current.attribution ?? ''}
                />
                <TextField
                  required
                  label="Language"
                  name="locale"
                  defaultValue={current.locale ?? locale}
                />
                <TextField
                  required
                  label="Channel"
                  name="channel"
                  defaultValue={current.channel ?? ''}
                />
                <TextField
                  required
                  label="Region"
                  name="region"
                  defaultValue={current.region ?? ''}
                />
                <TextField
                  required
                  label="Expires at (local time)"
                  name="expires"
                  type="datetime-local"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <Button type="submit" disabled={busy}>
                  Propose a new edition
                </Button>
              </Stack>
            )}
            {view === 'testimonial-approval' && eligible && (
              <Button disabled={busy} onClick={approve}>
                {current.status === 'APPROVED'
                  ? 'Check approved preview'
                  : 'Approve this edition for preview'}
              </Button>
            )}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
