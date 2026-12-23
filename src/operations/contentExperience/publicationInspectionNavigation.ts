import { selectModuleConnection } from '../../bootstrap/publicBootstrap';
import type {
  AxisAuthenticatedBootstrap,
  AxisModuleConnection,
} from '../../bootstrap/publicBootstrap';
import { validPublicationCode } from './api/publicationInspectionClient';
type Coordinates = Readonly<{
  server?: string | undefined;
  environment?: string | undefined;
}>;

/** Qualify the same nPublish runtime and admitted inspection route, without granting any command. */
export function publicationInspectionSource(
  bootstrap: AxisAuthenticatedBootstrap,
  origin: Coordinates,
  code: string,
): AxisModuleConnection | undefined {
  return validPublicationCode(code)
    ? publicationWorkspaceSource(bootstrap, origin)
    : undefined;
}

/** Filter by the owner's current receiver projection before offering inspection or a direct handoff. */
export function publicationSources(bootstrap: AxisAuthenticatedBootstrap) {
  const entries = bootstrap.navigation.filter(
    (item) =>
      item.moduleName === 'publish' &&
      item.route === '/publishing/requests' &&
      ['UP', 'DEGRADED'].includes(item.availability) &&
      ['ACTIVE', 'PREVIEW'].includes(item.featureState ?? 'ACTIVE'),
  );
  const servers = entries.length === 1 ? entries[0]?.eligibleServers : undefined;
  return (bootstrap.moduleConnections.publish ?? []).filter(
    (item) =>
      item.moduleName === 'publish' &&
      item.server &&
      servers?.includes(item.server) &&
      ['UP', 'DEGRADED'].includes(item.state),
  );
}

/** A held submission can open its exact workspace even before a request code is known. */
export function publicationWorkspaceSource(
  bootstrap: AxisAuthenticatedBootstrap,
  origin: Coordinates,
) {
  if (
    !origin.server ||
    !origin.environment ||
    !publishingDestination(bootstrap, '/publishing/requests')
  )
    return undefined;
  const sources = publicationSources(bootstrap).filter(
    (item) =>
      item.moduleName === 'publish' &&
      item.server === origin.server &&
      item.environment === origin.environment &&
      ['UP', 'DEGRADED'].includes(item.state),
  );
  return sources.length === 1 ? sources[0] : undefined;
}

/** A recorded reference opens exact-source inspection; it is not proof of current public delivery. */
export function publicationInspectionPath(
  bootstrap: AxisAuthenticatedBootstrap,
  origin: Coordinates,
  code: string,
): string | undefined {
  if (
    !publicationInspectionSource(bootstrap, origin, code) ||
    !origin.server ||
    !origin.environment
  )
    return undefined;
  return `/publishing/requests?${new URLSearchParams({ publicationCode: code, sourceServer: origin.server, sourceEnvironment: origin.environment }).toString()}`;
}

/** Use Workflow's operational receiver even when Publishing supplies the menu alias. */
export function publicationInbox(bootstrap: AxisAuthenticatedBootstrap) {
  const receiver = selectModuleConnection(bootstrap, 'workflow', {
    runtimeRoleCode: 'PROCESS',
    publicationRole: 'OPERATIONAL',
  });
  return receiver?.moduleName === 'workflow' &&
    bootstrap.navigation.some(
      (item) =>
        item.route === '/process/tasks' &&
        ['workflow', 'publish'].includes(item.moduleName) &&
        ['ACTIVE', 'PREVIEW'].includes(item.featureState ?? 'ACTIVE') &&
        ['UP', 'DEGRADED'].includes(item.availability),
    )
    ? receiver
    : undefined;
}

/** Match actual contributed navigation. Help text, readiness and a shared group grant no destination. */
export function publishingDestination(
  bootstrap: AxisAuthenticatedBootstrap,
  route: string,
) {
  if (route === '/process/tasks') return Boolean(publicationInbox(bootstrap));
  const entries = bootstrap.navigation.filter((item) => item.route === route);
  const item = entries[0];
  if (
    entries.length !== 1 ||
    !item ||
    !['ACTIVE', 'PREVIEW'].includes(item.featureState ?? 'ACTIVE') ||
    !['UP', 'DEGRADED'].includes(item.availability)
  )
    return false;
  if (route === '/publishing' || route.startsWith('/publishing/')) {
    const owner = [
      '/publishing/status',
      '/publishing/manifests',
      '/publishing/history',
    ].includes(route)
      ? 'cms'
      : 'publish';
    if (item.moduleName !== owner) return false;
  }
  if (route === '/publishing/requests') return publicationSources(bootstrap).length > 0;
  const receiver = selectModuleConnection(bootstrap, item.moduleName);
  return receiver?.moduleName === item.moduleName;
}
