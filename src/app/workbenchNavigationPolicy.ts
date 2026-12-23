import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisNavigationItem,
} from '../bootstrap/publicBootstrap';

/** Check the authenticated bootstrap before displaying a workbench link. */
export function canRenderWorkbenchNavigation(
  bootstrap: AxisAuthenticatedBootstrap,
  navigationItem: AxisNavigationItem,
): boolean {
  if (!navigationItem.workbenchTarget) return false;
  if (!['ACTIVE', 'PREVIEW'].includes(navigationItem.featureState ?? 'ACTIVE'))
    return false;
  if (!['UP', 'DEGRADED'].includes(navigationItem.availability)) return false;
  return Boolean(
    selectModuleConnection(bootstrap, navigationItem.workbenchTarget.moduleName),
  );
}
