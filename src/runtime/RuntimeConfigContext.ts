import { createContext, useContext } from 'react';

import type { AxisRuntimeConfig } from './runtimeConfig';

export const RuntimeConfigContext = createContext<AxisRuntimeConfig | null>(null);

/** Read the runtime settings provided to the Axis component tree. */
export function useRuntimeConfig(): AxisRuntimeConfig {
  const config = useContext(RuntimeConfigContext);
  if (!config) {
    throw new Error('Axis runtime configuration is not available');
  }
  return config;
}
