/** Projects Product and Pricing records from the authorized Staged receiver. The owning modules decide publication and availability. */
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import {
  loadWorkbenchRecords,
  loadWorkbenchSchemas,
} from '../../workbench/api/workbenchClient';
import type { WorkbenchRecord } from '../../workbench/api/workbenchContracts';

interface ProductSellabilityWorkspaceProps {
  readonly accessToken: string;
  readonly employeeId: string;
  readonly sessionGeneration: number;
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly navigation: AxisNavigationItem;
  readonly runtime: AxisRuntimeConfig;
}

const nextWorkspaceIds = new Set([
  'products',
  'product-localizations',
  'inventory-balances',
  'publishing-requests',
  'publication-dependencies',
  'online-publications',
  'publishing-audit',
  'scheduled-publications',
]);

function recordSummary(row: WorkbenchRecord) {
  return [
    'name',
    'sku',
    'code',
    'locale',
    'storeCode',
    'catalogVersion',
    'status',
    'unitAmount',
    'currency',
  ]
    .map((key) => row[key])
    .filter(
      (value): value is string | number =>
        (typeof value === 'string' && value.length > 0) || typeof value === 'number',
    );
}

/** Present availability checks for selling the selected product. */
export function ProductSellabilityWorkspace(props: ProductSellabilityWorkspaceProps) {
  const [input, setInput] = useState('');
  const [productCode, setProductCode] = useState('');
  const { bootstrap, navigation, runtime } = props;
  const connections = useMemo(
    () =>
      ['product', 'pricing'].flatMap((moduleName) => {
        const connection = selectModuleConnection(bootstrap, moduleName, {
          publicationRole: 'STAGED',
        });
        return connection ? [connection] : [];
      }),
    [bootstrap],
  );
  const evidence = useQuery({
    enabled: Boolean(
      productCode &&
      connections.some((connection) => connection.moduleName === 'product'),
    ),
    queryKey: [
      'product-sellability',
      props.sessionGeneration,
      props.employeeId,
      bootstrap.tenantCode,
      runtime.enterpriseCode,
      productCode,
      connections.map((connection) => [
        connection.moduleName,
        connection.instanceId,
        connection.endpoint,
      ]),
    ],
    queryFn: async ({ signal }) => {
      const configuration = {
        accessToken: props.accessToken,
        enterpriseCode: runtime.enterpriseCode,
        timeoutMs: runtime.requestTimeoutMs,
      };
      const schemas = await loadWorkbenchSchemas(connections, configuration);
      return Promise.all(
        schemas.flatMap((schema) => {
          const connection = connections.find(
            (candidate) =>
              candidate.moduleName === schema.moduleName &&
              candidate.instanceId === schema.connectionInstanceId,
          );
          const field =
            schema.moduleName === 'product' && schema.schemaName === 'product'
              ? 'code'
              : 'productCode';
          if (
            !connection ||
            !schema.operations.includes('search') ||
            schema.recordApi?.available === false ||
            !schema.queryCapabilities.filterFields.some(
              (filter) => filter.field === field && filter.operators.includes('EQUALS'),
            )
          )
            return [];
          return [
            loadWorkbenchRecords(
              connection,
              schema,
              configuration,
              {
                filters: {
                  operator: 'AND',
                  items: [{ field, operator: 'EQUALS', value: productCode }],
                },
                pageNumber: 1,
                pageSize: schema.queryCapabilities.defaultPageSize,
                search: '',
                sort: schema.queryCapabilities.defaultSort,
              },
              fetch,
              signal,
            ).then(
              (page) => ({
                schema,
                page,
              }),
              () => ({ schema, page: undefined }),
            ),
          ];
        }),
      );
    },
  });
  const destinations = bootstrap.navigation.filter(
    (item) =>
      nextWorkspaceIds.has(item.id) &&
      ['ACTIVE', 'PREVIEW'].includes(item.featureState ?? 'ACTIVE') &&
      ['UP', 'DEGRADED'].includes(item.availability),
  );
  const hasProductOwner = connections.some(
    (connection) => connection.moduleName === 'product',
  );
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        {navigation.label}
      </Typography>
      <Stack
        component="form"
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        onSubmit={(event) => {
          event.preventDefault();
          setProductCode(input.trim());
        }}
      >
        <TextField
          label="Product code"
          size="small"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button type="submit" disabled={!input.trim() || !hasProductOwner}>
          Find product
        </Button>
      </Stack>
      {!hasProductOwner && (
        <Alert severity="info">Staged product information is unavailable.</Alert>
      )}
      {evidence.isFetching && <LinearProgress aria-label="Loading product records" />}
      {evidence.isError && (
        <Alert severity="error">Product information could not be loaded.</Alert>
      )}
      {evidence.data && (
        <Stack spacing={2}>
          <Typography component="h2" variant="h6">
            Staged records for {productCode}
          </Typography>
          {!evidence.data.length && (
            <Alert severity="info">
              No searchable product records are available in this workspace.
            </Alert>
          )}
          {evidence.data.map(({ schema, page }) => (
            <Paper
              variant="outlined"
              key={schema.moduleName + '/' + schema.schemaName}
              sx={{ p: 2 }}
            >
              <Typography component="h3" variant="subtitle1">
                {schema.label}
              </Typography>
              {page ? (
                <>
                  <Typography>{page.totalCount} matching records</Typography>
                  {page.records.length > 0 && (
                    <ul>
                      {page.records.map((row, index) => (
                        <li key={typeof row.code === 'string' ? row.code : index}>
                          {recordSummary(row).map((value, i) => (
                            <span key={i}>
                              {i > 0 && ' · '}
                              <span>{value}</span>
                            </span>
                          ))}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <Typography>Records could not be loaded.</Typography>
              )}
            </Paper>
          ))}
        </Stack>
      )}
      {destinations.length > 0 && (
        <Stack
          component="nav"
          aria-label="Related workspaces"
          sx={{ alignItems: 'flex-start' }}
        >
          {destinations.map((item) => (
            <Button component={Link} to={item.route} key={item.id}>
              {item.label}
            </Button>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
