import { routePreferredServer } from './workbenchRouteModel';
import { resolveWorkbenchRelationshipSchema } from './form/workbenchRelatedDrafts';
import {
  planWorkbenchRelationshipDiscovery,
  loadWorkbenchRelationshipTarget,
  combineWorkbenchRelationshipQueries,
} from './form/workbenchRelationshipDiscovery';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import { CmsRoutePage } from '../app/CmsRoutePage';
import type { AxisSort } from '../app/table/axisTableSorting';
import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisModuleConnection,
  type AxisNavigationLifecycleAction,
  type AxisNavigationItem,
} from '../bootstrap/publicBootstrap';
import type { AxisRuntimeConfig } from '../runtime/runtimeConfig';
import {
  createWorkbenchRecord,
  bulkDeleteWorkbenchRecords,
  deleteWorkbenchRecord,
  executeWorkbenchLifecycleAction,
  loadWorkbenchRecords,
  discoverWorkbenchSchemas,
  previewWorkbenchDeleteImpact,
  updateWorkbenchRecord,
} from './api/workbenchClient';
import type {
  WorkbenchFilterGroup,
  WorkbenchRecord,
  WorkbenchRelationship,
  WorkbenchSchema,
} from './api/workbenchContracts';
import { isWorkbenchAuthoringSchema } from './api/workbenchContracts';
import type { WorkbenchRecordDetailPanel } from './detail/workbenchRecordDetailPanels';
import {
  workbenchRelationshipConnectionScope,
  type WorkbenchRelationshipLoadOptions,
} from './form/WorkbenchRelationshipRuntime';
import {
  loadWorkbenchPreferences,
  saveWorkbenchPreferences,
  schemaPreferenceKey,
  type WorkbenchPreferences,
  type WorkbenchSavedView,
} from './preferences/workbenchPreferences';
import {
  canRetainWorkbenchDiscovery,
  combineWorkbenchFilterGroups,
  currentDiscoveredWorkbenchSchema,
  relatedRecordPanelFilter,
  resolveWorkbenchDefaultColumns,
  resolveWorkbenchDeepLinkTarget,
  resolveWorkbenchLookupPageSize,
  resolveWorkbenchRecordSort,
  resolveWorkbenchRouteTarget,
  schemaWithValidQueryCapabilities,
  selectWorkbenchReferencedRecord,
  selectWorkbenchOwnerConnections,
  workbenchPresentationForbiddenFields,
  workbenchPresentationForSchema,
  workbenchFixedFilterGroup,
  workbenchReferenceLookupQuery,
  type WorkbenchRouteSchemaSelection,
} from './workbenchRouteModel';

export interface WorkbenchRoutePageProps {
  /** Local owner controls share the Workbench viewport; never CMS executable metadata. */
  readonly ownerHeader?: import('react').ReactNode;
  readonly accessToken: string;
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly channel: string;
  readonly cmsBaseUrl: string;
  readonly employeeId: string;
  readonly locale: string;
  readonly runtime: AxisRuntimeConfig;
  readonly routeNavigation?: AxisNavigationItem | undefined;
  readonly routeSchema?: WorkbenchRouteSchemaSelection | undefined;
  readonly site: string;
  readonly ownerTransport?:
    | { readonly scopeKey: string; readonly fetch: typeof fetch }
    | undefined;
}

function workbenchRecordKey(
  record: Readonly<Record<string, unknown>>,
  index: number,
): string {
  const identity = record._id ?? record.code;
  return typeof identity === 'string' || typeof identity === 'number'
    ? String(identity)
    : `record-${String(index)}`;
}

function recordWithoutForbiddenFields(
  record: WorkbenchRecord,
  forbiddenFields: readonly string[],
): WorkbenchRecord {
  if (forbiddenFields.length === 0) return record;
  const forbidden = new Set(forbiddenFields);
  return Object.fromEntries(
    Object.entries(record).filter(([fieldName]) => !forbidden.has(fieldName)),
  );
}

function workbenchConnectionModuleName(schema: WorkbenchSchema): string {
  return schema.connectionModuleName ?? schema.moduleName;
}

function selectWorkbenchSchemaConnection(
  bootstrap: AxisAuthenticatedBootstrap,
  schema: WorkbenchSchema,
): AxisModuleConnection | undefined {
  const moduleName = workbenchConnectionModuleName(schema);
  return selectModuleConnection(bootstrap, moduleName, {
    ...(schema.connectionInstanceId ? { instanceId: schema.connectionInstanceId } : {}),
    ...(schema.connectionEnvironment
      ? { environment: schema.connectionEnvironment }
      : {}),
    ...(schema.connectionServer ? { server: schema.connectionServer } : {}),
  });
}

interface OpenedReferenceRecord {
  readonly record: WorkbenchRecord;
  readonly reference: string;
  readonly relationship: WorkbenchRelationship;
  readonly schema: WorkbenchSchema;
}

/** Resolve the workbench destination and coordinate record operations. */
export function WorkbenchRoutePage(props: WorkbenchRoutePageProps) {
  const location = useLocation();
  const [selectedSchema, setSelectedSchema] = useState<WorkbenchSchema>();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] =
    useState<Readonly<Record<string, unknown>>>();
  const [openedReferenceRecord, setOpenedReferenceRecord] =
    useState<OpenedReferenceRecord>();
  const [editOpen, setEditOpen] = useState(false);

  const [recordSearchInput, setRecordSearchInput] = useState('');
  const [recordSearch, setRecordSearch] = useState('');
  const [recordFilters, setRecordFilters] = useState<WorkbenchFilterGroup>();
  const [recordPageNumber, setRecordPageNumber] = useState(1);
  const [recordPageSize, setRecordPageSize] = useState(25);
  const [recordSortOverride, setRecordSortOverride] = useState<AxisSort>();
  const preferenceScope = useMemo(
    () => ({
      employeeId: props.employeeId,
      tenantCode: props.bootstrap.tenantCode,
      enterpriseCode: props.runtime.enterpriseCode,
    }),
    [props.bootstrap.tenantCode, props.employeeId, props.runtime.enterpriseCode],
  );
  const [preferences, setPreferences] = useState<WorkbenchPreferences>(() =>
    loadWorkbenchPreferences(preferenceScope),
  );
  const [visibleColumns, setVisibleColumns] = useState<readonly string[]>([]);
  const [selectedRecordKeys, setSelectedRecordKeys] = useState<readonly string[]>([]);
  const consumedDeepLinkKey = useRef<string | undefined>(undefined);
  const queryClient = useQueryClient();
  const updatePreferences = useCallback(
    (next: WorkbenchPreferences) => {
      setPreferences(next);
      saveWorkbenchPreferences(preferenceScope, next);
    },
    [preferenceScope],
  );
  const configuration = useMemo(
    () => ({
      accessToken: props.accessToken,
      enterpriseCode: props.runtime.enterpriseCode,
      timeoutMs: props.runtime.requestTimeoutMs,
      ...(props.ownerTransport ? { ownerFetch: props.ownerTransport.fetch } : {}),
    }),
    [
      props.accessToken,
      props.runtime.enterpriseCode,
      props.runtime.requestTimeoutMs,
      props.ownerTransport,
    ],
  );
  const connections = useMemo(() => {
    const allConnections = Object.values(props.bootstrap.moduleConnections).flatMap(
      (moduleConnections) => [...moduleConnections],
    );
    if (!props.routeSchema) return allConnections;
    const ownerConnections =
      props.bootstrap.moduleConnections[props.routeSchema.moduleName] ?? [];
    const selector = props.routeNavigation?.workbenchPresentation?.ownerSelector;
    if (selector)
      return [...selectWorkbenchOwnerConnections(ownerConnections, selector)];
    const available = ownerConnections.filter(
      (connection) =>
        ['UP', 'DEGRADED'].includes(connection.state) &&
        connection.runtimeRole?.publication !== 'ONLINE',
    );
    const authoring = available.filter(
      (connection) => connection.runtimeRole?.publication === 'STAGED',
    );
    const selected = authoring.length ? authoring : available;
    return selected.length === 1 ? selected : [];
  }, [
    props.bootstrap,
    props.routeSchema,
    props.routeNavigation?.workbenchPresentation?.ownerSelector,
  ]);
  const connectionKeys = useMemo(
    () =>
      connections
        .map((connection) =>
          JSON.stringify([
            connection.moduleName,
            connection.instanceId,
            connection.endpoint,
            connection.environment,
            connection.server,
            connection.state,
            connection.runtimeRole?.code,
            connection.runtimeRole?.publication,
          ]),
        )
        .sort(),
    [connections],
  );
  const referenceActor = useMemo(
    () => ({ token: props.accessToken, id: crypto.randomUUID() }),
    [props.accessToken],
  );
  const ownerDiscovery = props.routeNavigation?.workbenchPresentation?.schemaDiscovery;
  const discoveryScopeKey = JSON.stringify([
    referenceActor.id,
    props.ownerTransport?.scopeKey,
    props.employeeId,
    props.bootstrap.tenantCode,
    props.runtime.enterpriseCode,
    props.runtime.projectCode,
    props.routeNavigation?.id,
    props.routeSchema?.moduleName,
    props.routeSchema?.schemaName,
    ownerDiscovery?.path,
    ownerDiscovery?.apiVersion,
    props.routeNavigation?.workbenchPresentation?.ownerSelector,
    ownerDiscovery ? props.routeNavigation?.moduleName : undefined,
  ]);
  const schemas = useQuery({
    queryKey: ['schema-workbench', 'schemas', discoveryScopeKey, connectionKeys],
    placeholderData: (previous, query) =>
      !props.routeSchema &&
      !props.ownerTransport &&
      canRetainWorkbenchDiscovery(query?.queryKey, discoveryScopeKey, connectionKeys)
        ? previous
        : undefined,
    queryFn: () =>
      discoverWorkbenchSchemas(
        connections,
        configuration,
        fetch,
        props.routeNavigation?.workbenchPresentation?.schemaDiscovery
          ? {
              moduleName: props.routeNavigation.moduleName,
              descriptor: props.routeNavigation.workbenchPresentation.schemaDiscovery,
            }
          : undefined,
      ),
  });
  const discoveredSchemas = schemas.isError ? undefined : schemas.data?.schemas;
  const discoveredSelection = currentDiscoveredWorkbenchSchema(
    selectedSchema,
    discoveredSchemas,
  );
  const normalizedSelectedSchema = discoveredSelection
    ? schemaWithValidQueryCapabilities(discoveredSelection)
    : undefined;
  const referenceTargets = props.ownerTransport
    ? []
    : planWorkbenchRelationshipDiscovery(
        normalizedSelectedSchema,
        discoveredSchemas ?? [],
        props.bootstrap,
      );
  const referenceSchemas = useQueries({
    queries: referenceTargets.map((target) => ({
      queryKey: [
        'schema-workbench',
        'related-schemas',
        referenceActor.id,
        props.bootstrap.tenantCode,
        props.runtime.enterpriseCode,
        props.runtime.projectCode,
        normalizedSelectedSchema?.connectionInstanceId,
        normalizedSelectedSchema?.connectionServer,
        normalizedSelectedSchema?.connectionEnvironment,
        target.moduleName,
        target.schemaName,
        target.connection.instanceId,
        target.connection.endpoint,
        target.connection.runtimeRole?.publication,
      ],
      queryFn: () => loadWorkbenchRelationshipTarget(target, configuration),
      retry: false,
    })),
    combine: combineWorkbenchRelationshipQueries,
  });
  const relationshipSchemas = useMemo(
    () => [...(discoveredSchemas ?? []), ...referenceSchemas],
    [discoveredSchemas, referenceSchemas],
  );
  const fixedRecordFilters = normalizedSelectedSchema
    ? workbenchFixedFilterGroup(
        normalizedSelectedSchema,
        workbenchPresentationForSchema(props.routeNavigation, normalizedSelectedSchema),
      )
    : undefined;
  const effectiveRecordFilters = combineWorkbenchFilterGroups(
    fixedRecordFilters,
    recordFilters,
  );
  const recordConnection = normalizedSelectedSchema
    ? selectWorkbenchSchemaConnection(props.bootstrap, normalizedSelectedSchema)
    : undefined;
  const routeOwnerConnection = connections.length === 1 ? connections[0] : undefined;
  const routeParentLabel =
    props.routeNavigation?.parentId !== undefined
      ? props.bootstrap.navigation.find(
          (item) =>
            item.moduleName ===
              (props.routeNavigation?.parentModuleName ??
                props.routeNavigation?.moduleName) &&
            item.id === props.routeNavigation?.parentId,
        )?.label
      : undefined;
  useEffect(() => {
    const timeout = globalThis.setTimeout(() => {
      setRecordSearch(recordSearchInput.trim());
      setRecordPageNumber(1);
    }, 300);
    return () => globalThis.clearTimeout(timeout);
  }, [recordSearchInput]);
  const effectiveRecordSort = resolveWorkbenchRecordSort(
    normalizedSelectedSchema,
    recordSortOverride,
  );
  const recordQueryPrefix = [
    'schema-workbench',
    'records',
    ...(props.ownerTransport ? [props.ownerTransport.scopeKey] : []),
    props.employeeId,
    props.runtime.enterpriseCode,
    recordConnection?.instanceId,
    recordConnection?.endpoint,
    normalizedSelectedSchema?.moduleName,
    normalizedSelectedSchema?.schemaName,
    JSON.stringify(normalizedSelectedSchema?.apiOperations ?? null),
  ];
  const records = useQuery({
    enabled: Boolean(
      normalizedSelectedSchema &&
      normalizedSelectedSchema.operations.includes('search') &&
      recordConnection &&
      !createOpen &&
      !editOpen,
    ),
    queryKey: [
      ...recordQueryPrefix,
      recordSearch,
      JSON.stringify(effectiveRecordFilters ?? null),
      recordPageNumber,
      recordPageSize,
      effectiveRecordSort.field,
      effectiveRecordSort.direction,
    ],
    queryFn: ({ signal }) => {
      if (!normalizedSelectedSchema || !recordConnection) {
        throw new Error('The selected schema module is unavailable');
      }
      return loadWorkbenchRecords(
        recordConnection,
        normalizedSelectedSchema,
        configuration,
        {
          search: recordSearch,
          ...(effectiveRecordFilters ? { filters: effectiveRecordFilters } : {}),
          pageNumber: recordPageNumber,
          pageSize: recordPageSize,
          sort: effectiveRecordSort,
        },
        fetch,
        signal,
      );
    },
  });
  const detailPanelQueryInputs = useMemo(
    () =>
      (props.routeNavigation?.detailPanels ?? []).map((panel) => {
        const schema = (discoveredSchemas ?? []).find(
          (candidate) =>
            candidate.moduleName === panel.target.moduleName &&
            candidate.schemaName === panel.target.schemaName,
        );
        const normalizedSchema = schema
          ? schemaWithValidQueryCapabilities(schema)
          : undefined;
        const connection = normalizedSchema
          ? selectWorkbenchSchemaConnection(props.bootstrap, normalizedSchema)
          : undefined;
        const filters = relatedRecordPanelFilter(selectedRecord, panel);
        const enabled = Boolean(
          selectedRecord &&
          normalizedSchema &&
          connection &&
          (!panel.relation || filters),
        );
        return Object.freeze({
          panel,
          schema: normalizedSchema,
          connection,
          filters,
          enabled,
        });
      }),
    [
      props.bootstrap,
      props.routeNavigation?.detailPanels,
      discoveredSchemas,
      selectedRecord,
    ],
  );
  const detailPanelQueries = useQueries({
    queries: detailPanelQueryInputs.map((input) => ({
      enabled: input.enabled,
      queryKey: [
        'schema-workbench',
        'related-records',
        ...(props.ownerTransport ? [props.ownerTransport.scopeKey] : []),
        props.runtime.enterpriseCode,
        input.panel.id,
        input.connection?.instanceId,
        input.connection?.endpoint,
        input.schema?.moduleName,
        input.schema?.schemaName,
        JSON.stringify(input.filters ?? null),
      ],
      queryFn: ({ signal }) => {
        if (!input.schema || !input.connection) {
          throw new Error('The related schema module is unavailable');
        }
        return loadWorkbenchRecords(
          input.connection,
          input.schema,
          configuration,
          {
            search: '',
            ...(input.filters ? { filters: input.filters } : {}),
            pageNumber: 1,
            pageSize: Math.min(input.schema.queryCapabilities.defaultPageSize, 10),
            sort: resolveWorkbenchRecordSort(input.schema, undefined),
          },
          fetch,
          signal,
        );
      },
    })),
  });
  const selectedRecordDetailPanels: readonly WorkbenchRecordDetailPanel[] = useMemo(
    () =>
      detailPanelQueryInputs.map((input, index) => {
        const query = detailPanelQueries[index];
        return Object.freeze({
          panel: input.panel,
          schema: input.schema,
          page: query?.data,
          loading: Boolean(query?.isLoading || query?.isFetching),
          error:
            query?.error instanceof Error
              ? query.error.message
              : input.enabled
                ? undefined
                : input.schema
                  ? undefined
                  : 'The related schema is not available',
        });
      }),
    [detailPanelQueries, detailPanelQueryInputs],
  );
  const createRecord = useMutation({
    mutationFn: (model: Readonly<Record<string, unknown>>) => {
      if (!normalizedSelectedSchema || !recordConnection) {
        throw new Error('The selected schema module is unavailable');
      }
      return createWorkbenchRecord(
        recordConnection,
        normalizedSelectedSchema,
        model,
        configuration,
      );
    },
    onSuccess: async (created) => {
      setCreateOpen(false);
      setSelectedRecord(created);
      setEditOpen(false);
      await queryClient.invalidateQueries({
        queryKey: recordQueryPrefix,
      });
    },
  });
  const updateRecord = useMutation({
    mutationFn: (model: Readonly<Record<string, unknown>>) => {
      if (!normalizedSelectedSchema || !recordConnection || !selectedRecord) {
        throw new Error('The selected schema module is unavailable');
      }
      return updateWorkbenchRecord(
        recordConnection,
        normalizedSelectedSchema,
        selectedRecord,
        model,
        configuration,
      );
    },
    onSuccess: async (updated) => {
      setSelectedRecord(updated);
      setEditOpen(false);
      await queryClient.invalidateQueries({
        queryKey: recordQueryPrefix,
      });
    },
  });
  // A review is usable only while its actor, receiver, schema and record are unchanged.
  const deletionSubject = {
    schema: discoveredSelection,
    record: selectedRecord,
    connection: recordConnection,
    configuration,
    tenant: props.bootstrap.tenantCode,
    employee: props.employeeId,
  };
  const [deleteReview, setDeleteReview] = useState<typeof deletionSubject>();
  const deleteOpen =
    deleteReview !== undefined &&
    deleteReview.schema === discoveredSelection &&
    deleteReview.record === selectedRecord &&
    deleteReview.connection === recordConnection &&
    deleteReview.configuration === configuration &&
    deleteReview.tenant === props.bootstrap.tenantCode &&
    deleteReview.employee === props.employeeId;
  if (deleteReview && !deleteOpen) setDeleteReview(undefined);
  const deleteImpact = useMutation({
    mutationFn: async () => {
      if (!normalizedSelectedSchema || !recordConnection || !selectedRecord) {
        throw new Error('The selected schema module is unavailable');
      }
      const impact = await previewWorkbenchDeleteImpact(
        recordConnection,
        normalizedSelectedSchema,
        selectedRecord,
        configuration,
      );
      if (impact.targetCount !== 1)
        throw new Error(
          'The selected record could not be confirmed. Refresh the list before reviewing deletion again.',
        );
      return impact;
    },
  });
  const deleteRecord = useMutation({
    mutationFn: () => {
      if (
        !deleteOpen ||
        !deleteImpact.isSuccess ||
        deleteImpact.data.blocked ||
        deleteImpact.data.targetCount !== 1 ||
        !normalizedSelectedSchema ||
        !recordConnection ||
        !selectedRecord
      ) {
        throw new Error(
          'Review the selected record and its references before deletion.',
        );
      }
      return deleteWorkbenchRecord(
        recordConnection,
        normalizedSelectedSchema,
        selectedRecord,
        configuration,
        `axis-${crypto.randomUUID()}`,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: recordQueryPrefix,
      });
    },
  });
  const bulkDelete = useMutation({
    mutationFn: () => {
      if (!normalizedSelectedSchema || !recordConnection) {
        throw new Error('The selected schema module is unavailable');
      }
      const selected = (records.data?.records ?? []).filter((record, index) =>
        selectedRecordKeys.includes(workbenchRecordKey(record, index)),
      );
      return bulkDeleteWorkbenchRecords(
        recordConnection,
        normalizedSelectedSchema,
        selected,
        configuration,
        `axis-${crypto.randomUUID()}`,
      );
    },
    onSuccess: async () => {
      setSelectedRecordKeys([]);
      await queryClient.invalidateQueries({
        queryKey: recordQueryPrefix,
      });
    },
  });
  const lifecycleAction = useMutation({
    mutationFn: async ({
      action,
      record,
      input,
    }: {
      readonly action: AxisNavigationLifecycleAction;
      readonly record: WorkbenchRecord;
      readonly input?: Readonly<Record<string, string>> | undefined;
    }) => {
      if (!normalizedSelectedSchema || !recordConnection) {
        throw new Error('Select a schema before executing a lifecycle action');
      }
      const presentation = workbenchPresentationForSchema(
        props.routeNavigation,
        normalizedSelectedSchema,
      );
      const actionConnection =
        action.ownerModule &&
        action.ownerModule !== workbenchConnectionModuleName(normalizedSelectedSchema)
          ? selectModuleConnection(props.bootstrap, action.ownerModule)
          : recordConnection;
      if (!actionConnection) {
        throw new Error('Lifecycle action owner module is unavailable');
      }
      return executeWorkbenchLifecycleAction(
        actionConnection,
        normalizedSelectedSchema,
        action,
        recordWithoutForbiddenFields(
          record,
          workbenchPresentationForbiddenFields(presentation),
        ),
        configuration,
        `${props.employeeId}:${normalizedSelectedSchema.moduleName}:${normalizedSelectedSchema.schemaName}:${action.id}:${crypto.randomUUID()}`,
        input,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: recordQueryPrefix,
      });
    },
  });
  const selectWorkbenchSchema = useCallback(
    (
      schema: WorkbenchSchema,
      options: {
        readonly openCreate?: boolean;
        readonly recordSearch?: string | undefined;
      } = {},
    ) => {
      const normalizedSchema = schemaWithValidQueryCapabilities(schema);
      const nextRecordSearch = options.recordSearch?.trim() ?? '';
      createRecord.reset();
      updateRecord.reset();
      deleteRecord.reset();
      deleteImpact.reset();
      bulkDelete.reset();
      lifecycleAction.reset();
      setCreateOpen(Boolean(options.openCreate));
      setEditOpen(false);
      setSelectedRecord(undefined);
      setOpenedReferenceRecord(undefined);
      setDeleteReview(undefined);
      setRecordSearchInput(nextRecordSearch);
      setRecordSearch(nextRecordSearch);
      setRecordFilters(undefined);
      setRecordPageNumber(1);
      setRecordPageSize(normalizedSchema.queryCapabilities.defaultPageSize);
      setRecordSortOverride(undefined);
      const key = schemaPreferenceKey(
        normalizedSchema.moduleName,
        normalizedSchema.schemaName,
      );
      const schemaPreference = preferences.schemaPreferences[key];
      const defaultColumns = resolveWorkbenchDefaultColumns(
        normalizedSchema,
        workbenchPresentationForSchema(props.routeNavigation, normalizedSchema),
      );
      setVisibleColumns(
        schemaPreference?.visibleColumns.length
          ? schemaPreference.visibleColumns
          : defaultColumns,
      );
      setSelectedRecordKeys([]);
      updatePreferences({
        ...preferences,
        recentSchemas: Object.freeze(
          [key, ...preferences.recentSchemas.filter((item) => item !== key)].slice(
            0,
            10,
          ),
        ),
      });
      setSelectedSchema(normalizedSchema);
    },
    [
      bulkDelete,
      createRecord,
      setDeleteReview,
      deleteImpact,
      deleteRecord,
      preferences,
      props.routeNavigation,
      updatePreferences,
      updateRecord,
      lifecycleAction,
    ],
  );
  const deepLinkTarget = useMemo(() => {
    const routeScopeKey = props.routeNavigation
      ? JSON.stringify({
          id: props.routeNavigation.id,
          route: props.routeNavigation.route,
          moduleName: props.routeNavigation.moduleName,
          target: props.routeNavigation.workbenchTarget,
          fixedFilters: props.routeNavigation.workbenchPresentation?.fixedFilters ?? [],
          schemaDiscovery: props.routeNavigation.workbenchPresentation?.schemaDiscovery,
          ownerSelector: props.routeNavigation.workbenchPresentation?.ownerSelector,
        })
      : undefined;
    return (
      resolveWorkbenchDeepLinkTarget(
        location.search,
        (discoveredSchemas ?? []).filter(isWorkbenchAuthoringSchema),
      ) ??
      resolveWorkbenchRouteTarget(
        props.routeSchema,
        (discoveredSchemas ?? []).filter(isWorkbenchAuthoringSchema),
        {
          environment: routeOwnerConnection?.environment,
          server: routePreferredServer(props.routeNavigation, routeOwnerConnection),
        },
        routeScopeKey,
      )
    );
  }, [
    location.search,
    props.routeNavigation,
    props.routeSchema,
    routeOwnerConnection,
    discoveredSchemas,
  ]);
  useEffect(() => {
    if (!deepLinkTarget || consumedDeepLinkKey.current === deepLinkTarget.key) return;
    const timeout = globalThis.setTimeout(() => {
      consumedDeepLinkKey.current = deepLinkTarget.key;
      selectWorkbenchSchema(deepLinkTarget.schema, {
        openCreate: deepLinkTarget.mode === 'create',
        recordSearch: deepLinkTarget.search,
      });
    }, 0);
    return () => globalThis.clearTimeout(timeout);
  }, [deepLinkTarget, selectWorkbenchSchema]);
  useEffect(() => {
    if (!props.routeSchema || schemas.isLoading || deepLinkTarget) return;
    const timeout = globalThis.setTimeout(() => {
      consumedDeepLinkKey.current = undefined;
      setSelectedSchema(undefined);
      setSelectedRecordKeys([]);
    }, 0);
    return () => globalThis.clearTimeout(timeout);
  }, [deepLinkTarget, props.routeSchema, schemas.isLoading]);
  const relationshipRuntime = useMemo(
    () => ({
      schemas: relationshipSchemas,
      retrySchemas: () => {
        void queryClient.refetchQueries({
          queryKey: ['schema-workbench', 'related-schemas', referenceActor.id],
          type: 'active',
        });
      },
      queryScope: [
        referenceActor.id,
        props.bootstrap.tenantCode,
        props.runtime.enterpriseCode,
        workbenchRelationshipConnectionScope(props.bootstrap.moduleConnections),
      ],
      createRecord: (
        schema: WorkbenchSchema,
        model: Readonly<Record<string, unknown>>,
      ) => {
        const normalizedSchema = schemaWithValidQueryCapabilities(schema);
        const connection = selectWorkbenchSchemaConnection(
          props.bootstrap,
          normalizedSchema,
        );
        if (!connection) {
          return Promise.reject(new Error('The related schema module is unavailable'));
        }
        return createWorkbenchRecord(
          connection,
          normalizedSchema,
          model,
          configuration,
        );
      },
      loadRecords: (
        schema: WorkbenchSchema,
        options?: WorkbenchRelationshipLoadOptions,
      ) => {
        const normalizedSchema = schemaWithValidQueryCapabilities(schema);
        const connection = selectWorkbenchSchemaConnection(
          props.bootstrap,
          normalizedSchema,
        );
        if (!connection) {
          return Promise.reject(new Error('The related schema module is unavailable'));
        }
        return loadWorkbenchRecords(connection, normalizedSchema, configuration, {
          search: options?.search ?? '',
          filters: options?.filters,
          pageNumber: options?.pageNumber ?? 1,
          pageSize:
            options?.pageSize ?? resolveWorkbenchLookupPageSize(normalizedSchema),
          sort: resolveWorkbenchRecordSort(normalizedSchema, undefined),
        });
      },
      resolveRecord: async (
        relationship: WorkbenchRelationship,
        reference: string,
        sourceSchema?: WorkbenchSchema,
      ) => {
        const source = sourceSchema ?? selectedSchema;
        if (!source) return undefined;
        const schema = resolveWorkbenchRelationshipSchema(
          relationshipSchemas,
          source,
          relationship,
        );
        if (!schema) return undefined;
        const normalizedSchema = schemaWithValidQueryCapabilities(schema);
        const connection = selectWorkbenchSchemaConnection(
          props.bootstrap,
          normalizedSchema,
        );
        if (!connection) {
          throw new Error('The related schema module is unavailable');
        }
        const page = await loadWorkbenchRecords(
          connection,
          normalizedSchema,
          configuration,
          workbenchReferenceLookupQuery(normalizedSchema, relationship, reference),
        );
        const record = selectWorkbenchReferencedRecord(
          page.records,
          relationship.referenceProperty,
          reference,
        );
        return record ? { record, schema: normalizedSchema } : undefined;
      },
      updateRecord: (
        schema: WorkbenchSchema,
        original: Readonly<Record<string, unknown>>,
        model: Readonly<Record<string, unknown>>,
      ) => {
        const normalizedSchema = schemaWithValidQueryCapabilities(schema);
        const connection = selectWorkbenchSchemaConnection(
          props.bootstrap,
          normalizedSchema,
        );
        if (!connection) {
          return Promise.reject(new Error('The related schema module is unavailable'));
        }
        return updateWorkbenchRecord(
          connection,
          normalizedSchema,
          original,
          model,
          configuration,
        ).then((saved) => {
          void queryClient.invalidateQueries({ queryKey: ['schema-workbench'] });
          return saved;
        });
      },
    }),
    [
      configuration,
      props.bootstrap,
      props.runtime.enterpriseCode,
      relationshipSchemas,
      referenceActor.id,
      selectedSchema,
      queryClient,
    ],
  );
  const openReferenceRecord = useCallback(
    async (relationship: WorkbenchRelationship, reference: string) => {
      if (!relationshipRuntime.resolveRecord) {
        throw new Error('Referenced records are not available');
      }
      const result = await relationshipRuntime.resolveRecord(relationship, reference);
      if (!result) {
        throw new Error('Referenced record was not found or is not authorized');
      }
      updateRecord.reset();
      deleteRecord.reset();
      deleteImpact.reset();
      lifecycleAction.reset();
      setEditOpen(false);
      setDeleteReview(undefined);
      setOpenedReferenceRecord({
        record: result.record,
        reference,
        relationship,
        schema: result.schema,
      });
    },
    [
      deleteImpact,
      deleteRecord,
      lifecycleAction,
      relationshipRuntime,
      setDeleteReview,
      updateRecord,
    ],
  );

  return (
    <CmsRoutePage
      embedded
      accessToken={props.accessToken}
      actions={{
        workbench: {
          ownerHeader: props.ownerHeader,
          accessToken: props.accessToken,
          bootstrap: props.bootstrap,
          runtime: props.runtime,
          scope: props.routeSchema
            ? {
                kind: 'navigation',
                navigationId: props.routeNavigation?.id,
                label: props.routeNavigation?.label,
                parentLabel: routeParentLabel,
                help: props.routeNavigation?.help,
                detailPanels: props.routeNavigation?.detailPanels,
                lifecycleActions: props.routeNavigation?.lifecycleActions,
                workbenchPresentation: normalizedSelectedSchema
                  ? workbenchPresentationForSchema(
                      props.routeNavigation,
                      normalizedSelectedSchema,
                    )
                  : undefined,
              }
            : { kind: 'global' },
          schemas: discoveredSchemas ?? [],
          schemasError: schemas.error?.message,
          unavailableSchemaSources: schemas.isError
            ? []
            : schemas.data?.unavailableSources,
          schemasLoading:
            schemas.isLoading || Boolean(deepLinkTarget && !normalizedSelectedSchema),
          selectedSchema: normalizedSelectedSchema,
          records: records.data?.records ?? [],
          recordSearch: recordSearchInput,
          recordFilters,
          recordPageNumber,
          recordPageSize,
          recordTotalCount: records.data?.totalCount ?? 0,
          recordSort: effectiveRecordSort,
          recordSortOverride,
          visibleColumns,
          favoriteSchemas: preferences.favoriteSchemas,
          recentSchemas: preferences.recentSchemas,
          selectedRecordKeys,
          savedViews: selectedSchema
            ? (preferences.schemaPreferences[
                schemaPreferenceKey(
                  selectedSchema.moduleName,
                  selectedSchema.schemaName,
                )
              ]?.savedViews ?? [])
            : [],
          recordsError: records.error?.message,
          recordsLoading: records.isLoading,
          createError: createRecord.error?.message,
          creating: createRecord.isPending,
          createOpen,
          relationshipRuntime,
          openedReferenceRecord,
          selectedRecord,
          selectedRecordDetailPanels,
          editOpen,
          updateError: updateRecord.error?.message,
          updating: updateRecord.isPending,
          deleteOpen,
          deleteError: deleteRecord.error?.message ?? deleteImpact.error?.message,
          deleting: deleteRecord.isPending,
          deleteImpact: deleteImpact.data,
          deleteImpactLoading: deleteImpact.isPending,
          bulkDeleteError: bulkDelete.error?.message,
          bulkDeleting: bulkDelete.isPending,
          lifecycleActionError: lifecycleAction.error?.message,
          clearLifecycleFeedback: () => {
            if (!lifecycleAction.isPending) lifecycleAction.reset();
          },
          lifecycleActionPendingId: lifecycleAction.isPending
            ? lifecycleAction.variables?.action.id
            : undefined,
          lifecycleActionResult: lifecycleAction.data,
          tenantCode: props.bootstrap.tenantCode,
          enterpriseCode: props.runtime.enterpriseCode,
          locale: props.locale,
          selectSchema: selectWorkbenchSchema,
          setRecordSearch: setRecordSearchInput,
          setRecordFilters: (filters) => {
            setRecordPageNumber(1);
            setRecordFilters(filters);
          },
          setRecordPageNumber,
          setRecordPageSize: (pageSize) => {
            setRecordPageNumber(1);
            setRecordPageSize(pageSize);
          },
          setRecordSort: (sort) => {
            setRecordPageNumber(1);
            setRecordSortOverride(sort);
          },
          setRecordSortOverride: (sort) => {
            setRecordPageNumber(1);
            setRecordSortOverride(sort);
          },
          setVisibleColumns: (columns) => {
            if (!selectedSchema) return;
            const key = schemaPreferenceKey(
              selectedSchema.moduleName,
              selectedSchema.schemaName,
            );
            setVisibleColumns(Object.freeze([...columns]));
            updatePreferences({
              ...preferences,
              schemaPreferences: {
                ...preferences.schemaPreferences,
                [key]: {
                  visibleColumns: Object.freeze([...columns]),
                  savedViews:
                    preferences.schemaPreferences[key]?.savedViews ?? Object.freeze([]),
                },
              },
            });
          },
          toggleFavoriteSchema: (schema) => {
            const key = schemaPreferenceKey(schema.moduleName, schema.schemaName);
            const exists = preferences.favoriteSchemas.includes(key);
            updatePreferences({
              ...preferences,
              favoriteSchemas: Object.freeze(
                exists
                  ? preferences.favoriteSchemas.filter((item) => item !== key)
                  : [key, ...preferences.favoriteSchemas].slice(0, 50),
              ),
            });
          },
          setSelectedRecordKeys: (keys) =>
            setSelectedRecordKeys(Object.freeze([...new Set(keys)])),
          saveView: (view) => {
            if (!selectedSchema) return;
            const key = schemaPreferenceKey(
              selectedSchema.moduleName,
              selectedSchema.schemaName,
            );
            const current = preferences.schemaPreferences[key];
            updatePreferences({
              ...preferences,
              schemaPreferences: {
                ...preferences.schemaPreferences,
                [key]: {
                  visibleColumns,
                  savedViews: Object.freeze(
                    [
                      view,
                      ...(current?.savedViews ?? []).filter(
                        (candidate) => candidate.name !== view.name,
                      ),
                    ].slice(0, 10),
                  ),
                },
              },
            });
          },
          deleteView: (name) => {
            if (!selectedSchema) return;
            const key = schemaPreferenceKey(
              selectedSchema.moduleName,
              selectedSchema.schemaName,
            );
            const current = preferences.schemaPreferences[key];
            updatePreferences({
              ...preferences,
              schemaPreferences: {
                ...preferences.schemaPreferences,
                [key]: {
                  visibleColumns,
                  savedViews: Object.freeze(
                    (current?.savedViews ?? []).filter(
                      (candidate) => candidate.name !== name,
                    ),
                  ),
                },
              },
            });
          },
          applyView: (view: WorkbenchSavedView) => {
            setRecordSearchInput(view.search);
            setRecordSearch(view.search);
            setRecordFilters(view.filters);
            setRecordPageNumber(1);
            setRecordPageSize(view.pageSize);
            setRecordSortOverride(view.sort);
            setVisibleColumns(view.visibleColumns);
            setSelectedRecordKeys([]);
          },
          beginCreate: () => {
            createRecord.reset();
            setCreateOpen(true);
          },
          cancelCreate: () => {
            createRecord.reset();
            setCreateOpen(false);
          },
          createRecord: (model) =>
            createRecord.mutateAsync(model).then(() => undefined),
          openReferenceRecord,
          closeReferenceRecord: () => setOpenedReferenceRecord(undefined),
          selectRecord: (record) => {
            updateRecord.reset();
            deleteRecord.reset();
            lifecycleAction.reset();
            setEditOpen(false);
            setOpenedReferenceRecord(undefined);
            setSelectedRecord(record);
            setDeleteReview(undefined);
          },
          closeRecord: () => {
            updateRecord.reset();
            deleteRecord.reset();
            lifecycleAction.reset();
            setEditOpen(false);
            setSelectedRecord(undefined);
            setOpenedReferenceRecord(undefined);
            setDeleteReview(undefined);
          },
          beginEdit: () => {
            updateRecord.reset();
            lifecycleAction.reset();
            setEditOpen(true);
          },
          cancelEdit: () => {
            updateRecord.reset();
            setEditOpen(false);
          },
          updateRecord: (model) =>
            updateRecord.mutateAsync(model).then(() => undefined),
          beginDelete: () => {
            deleteRecord.reset();
            deleteImpact.reset();
            setDeleteReview(deletionSubject);
            deleteImpact.mutate();
          },
          cancelDelete: () => {
            deleteImpact.reset();
            deleteRecord.reset();
            setDeleteReview(undefined);
          },
          confirmDelete: async () => {
            if (!deleteOpen || deleteRecord.isPending || deleteRecord.isError) return;
            // The observer owns any failure message. Never replay an uncertain write.
            await deleteRecord
              .mutateAsync(undefined, {
                onSuccess: () => {
                  setDeleteReview(undefined);
                  setEditOpen(false);
                  setSelectedRecord(undefined);
                },
              })
              .catch(() => undefined);
          },
          bulkDeleteSelected: () => bulkDelete.mutateAsync().then(() => undefined),
          executeLifecycleAction: (action, record, input) =>
            lifecycleAction.mutateAsync({ action, record, input }),
          retryRecords: () => void records.refetch(),
          retrySchemas: () => void schemas.refetch(),
        },
      }}
      channel={props.channel}
      cmsBaseUrl={props.cmsBaseUrl}
      enterpriseCode={props.runtime.enterpriseCode}
      locale={props.locale}
      path="/schema-workbench"
      site={props.site}
      timeoutMs={props.runtime.requestTimeoutMs}
    />
  );
}
