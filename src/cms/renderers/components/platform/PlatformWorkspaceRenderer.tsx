import { FunctionalModuleRegistryRoutePage } from '../../../../operations/moduleRegistry/FunctionalModuleRegistryRoutePage';
import { SetupAcceleratorsRoutePage } from '../../../../operations/setupAccelerators/SetupAcceleratorsRoutePage';
import { stringProperty } from '../../shared/rendererProperties';
import type { CmsComponentRendererProps } from '../../shared/rendererTypes';

/** Mount the selected platform operation from its CMS component. */
export function PlatformWorkspaceRenderer({
  component,
  actions,
}: CmsComponentRendererProps) {
  const controller = actions?.platform;
  if (
    !controller ||
    controller.renderer !== component.renderer ||
    !controller.bootstrap.navigation.includes(controller.navigation) ||
    controller.navigation.moduleName !== 'backoffice' ||
    !['UP', 'DEGRADED'].includes(controller.navigation.availability) ||
    !['ACTIVE', 'PREVIEW'].includes(controller.navigation.featureState ?? 'ACTIVE')
  ) {
    throw new Error('The selected Platform workspace is unavailable.');
  }
  const initialize = controller.renderer === 'axis.component.platform-initialize';
  if (controller.navigation.id !== (initialize ? 'setup-accelerators' : 'registry')) {
    throw new Error('The selected Platform owner does not match this workspace.');
  }
  const props = {
    accessToken: controller.accessToken,
    bootstrap: controller.bootstrap,
    runtime: controller.runtime,
    routeNavigation: controller.navigation,
    onBootstrapRefresh: controller.onBootstrapRefresh,
    presentation: {
      title: stringProperty(component, 'title'),
      introduction: stringProperty(component, 'introduction'),
    },
  };
  if (initialize) return <SetupAcceleratorsRoutePage {...props} />;
  return (
    <FunctionalModuleRegistryRoutePage
      {...props}
      sessionGeneration={controller.sessionGeneration}
      summary={
        controller.renderer === 'axis.component.platform-summary'
          ? {
              registered: stringProperty(component, 'primaryMetricLabel'),
              available: stringProperty(component, 'secondaryMetricLabel'),
              empty: stringProperty(component, 'emptyState'),
            }
          : undefined
      }
    />
  );
}
