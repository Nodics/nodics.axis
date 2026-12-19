/** Promotion's protected aggregate consumer; exports exactly the same safe projection as the dashboard. */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Button,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useAxisLocalization } from '../../localization/AxisLocalizationContext';
import { invokeOperationalOwner } from '../shared/operationalOwnerClient';
import {
  acquisitionChannels,
  acquisitionReport,
  type AcquisitionChannel,
  type AcquisitionReport,
  type AcquisitionReportSelection,
  type AcquisitionAggregate,
  type CouponWorkspace,
} from './couponOfferClient';
import { useCouponWorkspace, type CouponWorkspaceProps } from './useCouponWorkspace';
import { searchReportOffers, type ReportOfferOption } from './reportOfferLookup';

/** Uses only the advertised operational Promotion owner and retires results when that authority changes. */
export function CouponAcquisitionReportPanel(props: CouponWorkspaceProps) {
  const owner = useCouponWorkspace(props, 'reporting');
  if (!owner.allowed) return null;
  if (!owner.workspace || owner.pending)
    return (
      <Alert severity={owner.error ? 'error' : 'info'}>
        {owner.error || 'Loading owner workspace...'}
      </Alert>
    );
  return <Report owner={owner} workspace={owner.workspace} />;
}

/** Uses approved dimensions only; no raw customer drill-down or inferred zero for protected/unknown cells. */
function Report({
  owner,
  workspace,
}: {
  owner: ReturnType<typeof useCouponWorkspace>;
  workspace: CouponWorkspace;
}) {
  const { format } = useAxisLocalization();
  const [code, setCode] = useState(''),
    [view, setView] = useState<'ISSUER' | 'REDEEMER'>('ISSUER'),
    [scopeType, setScopeType] =
      useState<AcquisitionReportSelection['scope']['type']>('ENTERPRISE'),
    [scopeCode, setScopeCode] = useState(''),
    [fromDate, setFromDate] = useState(''),
    [toDate, setToDate] = useState(''),
    [breakdown, setBreakdown] =
      useState<AcquisitionReportSelection['breakdown']>('NONE'),
    [report, setReport] = useState<AcquisitionReport>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const active = useRef(true),
    running = useRef(false),
    l = workspace.labels;
  const [offerSearch, setOfferSearch] = useState(''),
    [offerOpen, setOfferOpen] = useState(false),
    [offerOptions, setOfferOptions] = useState<ReportOfferOption[]>([]),
    [selectedOffer, setSelectedOffer] = useState<ReportOfferOption | null>(null),
    [offersLoading, setOffersLoading] = useState(false),
    [offersError, setOffersError] = useState(false);
  const selectedScope =
    scopeType === 'ENTERPRISE' ? owner.configuration.enterpriseCode : scopeCode;
  const lookup = useMemo(() => {
    if (
      !code ||
      !/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(selectedScope) ||
      (fromDate && toDate && fromDate >= toDate)
    )
      return null;
    return {
      configuration: owner.configuration,
      promotionCode: code,
      filters: {
        view,
        scopeType,
        scopeCode: selectedScope,
        fromDate: fromDate || null,
        toDate: toDate || null,
      },
    };
  }, [owner.configuration, code, view, scopeType, selectedScope, fromDate, toDate]);
  const [discovery, setDiscovery] = useState<{
    lookup: NonNullable<typeof lookup>;
    choices: AcquisitionChannel[];
    channel: string;
    failed: boolean;
  }>();
  const current = discovery && discovery.lookup === lookup ? discovery : undefined;
  const channel = current?.channel || '';
  let channelFeedback: string | undefined;
  if (current?.failed)
    channelFeedback = format(
      'promotion.report.channelsUnavailable',
      'Channel choices could not be loaded.',
    );
  else if (current && current.choices.length === 0)
    channelFeedback = format(
      'promotion.report.noReportableActivity',
      'No reportable activity for this selection.',
    );
  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    void invokeOperationalOwner(
      lookup.configuration,
      'promotion',
      `/promotions/${encodeURIComponent(lookup.promotionCode)}/acquisition-report/channels`,
      lookup.filters,
      'POST',
      { signal: controller.signal },
    )
      .then(acquisitionChannels)
      .then((choices) => {
        if (!controller.signal.aborted)
          setDiscovery({
            lookup,
            choices,
            channel: choices.length === 1 ? choices[0]!.code : '',
            failed: false,
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setDiscovery({ lookup, choices: [], channel: '', failed: true });
      });
    return () => controller.abort();
  }, [lookup]);
  useEffect(() => {
    if (!offerOpen) return;
    const controller = new AbortController();
    setOfferOptions([]);
    setOffersLoading(true);
    setOffersError(false);
    const timer = setTimeout(() => {
      void searchReportOffers(owner.configuration, offerSearch, controller.signal)
        .then((rows) => {
          if (!controller.signal.aborted) setOfferOptions(rows);
        })
        .catch(() => {
          if (!controller.signal.aborted) setOffersError(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setOffersLoading(false);
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [offerOpen, offerSearch, owner.configuration]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  return (
    <Stack
      spacing={2}
      data-functional-module="promotion"
      sx={{ minWidth: 0, maxWidth: 1000, overflowWrap: 'anywhere' }}
    >
      <Typography component="h1" variant="h6">
        {l.reportTitle}
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <Autocomplete<ReportOfferOption>
          sx={{ minWidth: 260, flex: 1 }}
          options={offerOptions}
          value={selectedOffer}
          loading={offersLoading}
          loadingText={l.reportOffersLoading}
          noOptionsText={l.reportNoOffers}
          disabled={busy}
          filterOptions={(rows) => rows}
          getOptionLabel={(option) => option.name}
          isOptionEqualToValue={(a, b) => a.code === b.code}
          renderOption={(props, option) => (
            <li {...props} key={option.code}>
              <Stack>
                <span>{option.name}</span>
                <Typography variant="caption">{option.code}</Typography>
              </Stack>
            </li>
          )}
          onOpen={() => setOfferOpen(true)}
          onClose={() => setOfferOpen(false)}
          onInputChange={(_event, text, reason) => {
            if (reason === 'input' || reason === 'clear') {
              setOfferSearch(text);
              setCode('');
              setSelectedOffer(null);
              setReport(undefined);
            }
          }}
          onChange={(_event, choice) => {
            setSelectedOffer(choice);
            setCode(choice?.code || '');
            setReport(undefined);
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label={l.reportOffer}
              error={offersError}
              helperText={offersError ? l.reportOffersUnavailable : undefined}
            />
          )}
        />
        <TextField
          select
          sx={{ minWidth: 160 }}
          label={l.channel}
          value={channel}
          disabled={busy || !current?.choices.length}
          error={current?.failed === true}
          helperText={channelFeedback}
          onChange={(event) => {
            if (!current?.choices.some((choice) => choice.code === event.target.value))
              return;
            setDiscovery({ ...current, channel: event.target.value });
            setReport(undefined);
          }}
        >
          {current?.choices.map((choice) => (
            <MenuItem key={choice.code} value={choice.code}>
              {choice.name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <ToggleButtonGroup
        value={view}
        exclusive
        disabled={busy}
        onChange={(_event, next: 'ISSUER' | 'REDEEMER' | null) => {
          if (next) {
            setView(next);
            setReport(undefined);
          }
        }}
        aria-label={l.reportTitle}
      >
        <ToggleButton value="ISSUER">{l.issuer}</ToggleButton>
        <ToggleButton value="REDEEMER">{l.redeemer}</ToggleButton>
      </ToggleButtonGroup>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ flexWrap: 'wrap' }}
      >
        <TextField
          type="date"
          label={l.fromDate}
          value={fromDate}
          disabled={busy}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={(event) => {
            setFromDate(event.target.value);
            setReport(undefined);
          }}
        />
        <TextField
          type="date"
          label={l.toDate}
          value={toDate}
          disabled={busy}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={(event) => {
            setToDate(event.target.value);
            setReport(undefined);
          }}
        />
        <TextField
          select
          label={l.scopeType}
          value={scopeType}
          disabled={busy}
          sx={{ minWidth: 160 }}
          onChange={(event) => {
            setScopeType(event.target.value as typeof scopeType);
            setScopeCode('');
            setReport(undefined);
          }}
        >
          <MenuItem value="ENTERPRISE">{l.enterpriseScope}</MenuItem>
          <MenuItem value="OUTLET">{l.outletScope}</MenuItem>
          <MenuItem value="GROUP">{l.groupScope}</MenuItem>
        </TextField>
        {scopeType !== 'ENTERPRISE' && (
          <TextField
            label={l.scopeCode}
            value={scopeCode}
            disabled={busy}
            onChange={(event) => {
              setScopeCode(event.target.value);
              setReport(undefined);
            }}
          />
        )}
        <TextField
          select
          label={l.breakdown}
          value={breakdown}
          disabled={busy}
          sx={{ minWidth: 160 }}
          onChange={(event) => {
            setBreakdown(event.target.value as typeof breakdown);
            setReport(undefined);
          }}
        >
          <MenuItem value="NONE">{l.noBreakdown}</MenuItem>
          <MenuItem value="DAY">{l.dayBreakdown}</MenuItem>
          <MenuItem value="OUTLET">{l.outletScope}</MenuItem>
          <MenuItem value="ENTERPRISE">{l.enterpriseScope}</MenuItem>
        </TextField>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        <Button
          disabled={
            busy ||
            owner.pending ||
            !/^[A-Za-z0-9_.:@-]{1,128}$/.test(code) ||
            (scopeType !== 'ENTERPRISE' &&
              !/^[A-Za-z0-9_.:@-]{1,128}$/.test(scopeCode)) ||
            Boolean(fromDate && toDate && fromDate >= toDate) ||
            !/^[A-Za-z0-9_.:@-]{1,128}$/.test(channel)
          }
          onClick={() => {
            if (running.current) return;
            running.current = true;
            setBusy(true);
            setReport(undefined);
            setError('');
            const selection: AcquisitionReportSelection = {
              promotionCode: code,
              channelCode: channel,
              view,
              scope: {
                type: scopeType,
                code:
                  scopeType === 'ENTERPRISE'
                    ? owner.configuration.enterpriseCode
                    : scopeCode,
              },
              period: { fromDate: fromDate || null, toDate: toDate || null },
              breakdown,
            };
            void invokeOperationalOwner(
              owner.configuration,
              'promotion',
              `/promotions/${encodeURIComponent(code)}/acquisition-report`,
              {
                view,
                channelCode: channel,
                scopeType,
                scopeCode: selection.scope.code,
                fromDate: selection.period.fromDate,
                toDate: selection.period.toDate,
                breakdown,
              },
            )
              .then((value) => acquisitionReport(value, selection))
              .then((value) => {
                if (active.current) setReport(value);
              })
              .catch(() => {
                if (active.current)
                  setError('The owner aggregate could not be loaded.');
              })
              .finally(() => {
                running.current = false;
                if (active.current) setBusy(false);
              });
          }}
        >
          {l.loadReport}
        </Button>
        <Button
          disabled={!report || busy || owner.pending}
          onClick={() => {
            if (!report) return;
            const url = URL.createObjectURL(
                new Blob([JSON.stringify(report, null, 2)], {
                  type: 'application/json',
                }),
              ),
              link = document.createElement('a');
            link.href = url;
            link.download = 'coupon-acquisition.json';
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          {l.exportReport}
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {report && (
        <>
          {report.protected && (
            <Alert severity="info">
              {report.status === 'UNKNOWN' ? l.unknown : l.protected}
            </Alert>
          )}
          <Typography>
            {l.dataUpdatedThrough}:{' '}
            {report.dataUpdatedThrough ? (
              <time
                dateTime={report.dataUpdatedThrough}
                title={report.dataUpdatedThrough}
              >
                {new Date(report.dataUpdatedThrough).toLocaleString()} (
                {Intl.DateTimeFormat().resolvedOptions().timeZone})
              </time>
            ) : (
              l.unknown
            )}
          </Typography>
          {report.counts && report.rates && (
            <AggregateTable
              labels={l}
              title={l.noBreakdown}
              aggregate={{
                protected: report.protected,
                counts: report.counts,
                rates: report.rates,
              }}
            />
          )}
          {report.rows.map((row) => (
            <AggregateTable key={row.key} labels={l} title={row.key} aggregate={row} />
          ))}
        </>
      )}
    </Stack>
  );
}

/** Both totals and dimension rows render only the validated owner projection used by export. */
function AggregateTable({
  labels: l,
  title,
  aggregate: a,
}: {
  labels: CouponWorkspace['labels'];
  title: string;
  aggregate: AcquisitionAggregate;
}) {
  return (
    <Stack spacing={1} sx={{ overflowX: 'auto' }}>
      <Typography variant="subtitle2">{title}</Typography>
      <Table size="small" aria-label={`${l.reportTitle}: ${title}`}>
        <TableBody>
          {Object.entries(a.counts).map(([name, count]) => (
            <TableRow key={name}>
              <TableCell>{l[name as keyof typeof l]}</TableCell>
              <TableCell align="right">
                {count === null ? (a.protected ? l.protected : l.unknown) : count}
              </TableCell>
            </TableRow>
          ))}
          {Object.entries(a.rates).map(([name, rate]) => (
            <TableRow key={name}>
              <TableCell>{l[name as keyof typeof l]}</TableCell>
              <TableCell align="right">
                {rate.percent === null
                  ? a.protected
                    ? l.protected
                    : l.unknown
                  : rate.percent + '%'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}
