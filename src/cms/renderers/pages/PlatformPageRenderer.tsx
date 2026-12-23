import type { CmsPagePresentationProps } from '../shared/rendererTypes';
import { renderComponentCollection } from './renderComponentCollection';

/** Compose platform workspace slots for the resolved CMS page. */
export function PlatformPageRenderer({ page, actions }: CmsPagePresentationProps) {
  if (
    page.templateContract.renderer !== 'axis.template.platform' ||
    page.components.length !== 1 ||
    page.components[0]?.slot !== 'content'
  ) {
    throw new Error('Platform pages require one workspace in their content slot.');
  }
  return renderComponentCollection(page.components, actions);
}
