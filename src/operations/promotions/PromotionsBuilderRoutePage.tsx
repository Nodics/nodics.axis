import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../bootstrap/publicBootstrap';
import type { AxisRuntimeConfig } from '../../runtime/runtimeConfig';
import { ModuleWorkspacePlaceholder } from '../../app/ModuleWorkspacePlaceholder';
import { WorkbenchRoutePage } from '../../workbench/WorkbenchRoutePage';

interface PromotionsBuilderRoutePageProps {
  readonly accessToken: string;
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly channel: string;
  readonly cmsBaseUrl: string;
  readonly employeeId: string;
  readonly locale: string;
  readonly navigation: AxisNavigationItem;
  readonly runtime: AxisRuntimeConfig;
  readonly site: string;
}

/** Render only the Promotion workspace supplied by the authenticated receiver. */
export function PromotionsBuilderRoutePage(props: PromotionsBuilderRoutePageProps) {
  const routeNavigation = props.navigation;
  const target = routeNavigation.workbenchTarget;
  if (
    routeNavigation.moduleName !== 'promotion' ||
    target?.moduleName !== 'promotion' ||
    target.schemaName !== 'promotion'
  ) {
    return <ModuleWorkspacePlaceholder item={routeNavigation} />;
  }

  return (
    <WorkbenchRoutePage
      accessToken={props.accessToken}
      bootstrap={props.bootstrap}
      channel={props.channel}
      cmsBaseUrl={props.cmsBaseUrl}
      employeeId={props.employeeId}
      locale={props.locale}
      routeNavigation={routeNavigation}
      routeSchema={routeNavigation.workbenchTarget}
      runtime={props.runtime}
      site={props.site}
    />
  );
}
