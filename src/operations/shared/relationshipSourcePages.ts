import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisModuleConnection,
} from '../../bootstrap/publicBootstrap';
import {
  loadWorkbenchRecords,
  type WorkbenchClientConfiguration,
} from '../../workbench/api/workbenchClient';
import type {
  WorkbenchRecord,
  WorkbenchRecordPage,
  WorkbenchSchema,
} from '../../workbench/api/workbenchContracts';
import {
  resolveWorkbenchRecordSort,
  schemaWithValidQueryCapabilities,
} from '../../workbench/workbenchRouteModel';

/** Read a single authorized owner in page order. Never count an incomplete response as a full source. */
export async function completeRelationshipPage<
  P extends Omit<WorkbenchRecordPage, 'sort'>,
>(
  first: P,
  next: (pageNumber: number) => Promise<P | undefined>,
  deadline: number,
): Promise<P> {
  const { pageSize, totalCount } = first;
  const records: WorkbenchRecord[] = [];
  const seen = new Set<string>();
  let page: P | undefined = first;
  for (let number = 1; ; number++) {
    if (
      !page ||
      page.pageNumber !== number ||
      page.totalCount !== totalCount ||
      page.pageSize !== pageSize ||
      !Number.isSafeInteger(totalCount) ||
      totalCount < 0 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 0 ||
      (pageSize === 0 && totalCount !== 0) ||
      page.records.length !== Math.min(pageSize, totalCount - records.length)
    ) {
      throw new Error('The owner returned incomplete or changing pages.');
    }
    for (const record of page.records) {
      if (
        typeof record.code !== 'string' ||
        !record.code.trim() ||
        seen.has(record.code)
      )
        throw new Error(
          'A relationship record is missing its identity or was repeated.',
        );
      seen.add(record.code);
      records.push(record);
    }
    if (records.length === totalCount)
      return { ...first, records: Object.freeze(records) };
    if (Date.now() >= deadline)
      throw new Error('The owner did not finish within the request window.');
    page = await next(number + 1);
  }
}

function workbenchConnectionModuleName(schema: WorkbenchSchema): string {
  return schema.connectionModuleName ?? schema.moduleName;
}

/** Identify a schema for reuse in dashboard queries. */
export function schemaKey(moduleName: string, schemaName: string): string {
  return `${moduleName}:${schemaName}`;
}

function findSchema(
  schemas: readonly WorkbenchSchema[],
  moduleName: string,
  schemaName: string,
): WorkbenchSchema | undefined {
  return schemas.find(
    (schema) => schema.moduleName === moduleName && schema.schemaName === schemaName,
  );
}

function findSchemaConnection(
  bootstrap: AxisAuthenticatedBootstrap,
  schema: WorkbenchSchema,
): AxisModuleConnection | undefined {
  const moduleName = workbenchConnectionModuleName(schema);
  const connections = bootstrap.moduleConnections[moduleName] ?? [];
  return (
    connections.find(
      (connection) =>
        connection.instanceId === schema.connectionInstanceId &&
        ['UP', 'DEGRADED'].includes(connection.state),
    ) ?? selectModuleConnection(bootstrap, moduleName)
  );
}

/** Fetch the records requested for a dashboard schema. */
export async function loadSchemaRecords(
  bootstrap: AxisAuthenticatedBootstrap,
  configuration: WorkbenchClientConfiguration,
  schemas: readonly WorkbenchSchema[],
  moduleName: string,
  schemaName: string,
): Promise<WorkbenchRecordPage | undefined> {
  const discovered = findSchema(schemas, moduleName, schemaName);
  if (!discovered) return undefined;
  try {
    const schema = schemaWithValidQueryCapabilities(discovered);
    const connection = findSchemaConnection(bootstrap, schema);
    if (!connection) return undefined;
    const { defaultPageSize, sortableFields } = schema.queryCapabilities;
    const sort = resolveWorkbenchRecordSort(
      schema,
      sortableFields.includes('code') ? { field: 'code', direction: 'ASC' } : undefined,
    );
    const deadline = Date.now() + configuration.timeoutMs;
    const read = (pageNumber: number) =>
      loadWorkbenchRecords(connection, schema, configuration, {
        search: '',
        pageNumber,
        pageSize: defaultPageSize,
        sort,
      });
    return await completeRelationshipPage(await read(1), read, deadline);
  } catch {
    // Keep independent sources available, and report this source as unavailable.
    return undefined;
  }
}
