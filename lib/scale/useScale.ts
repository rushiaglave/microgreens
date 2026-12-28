import { useSyncExternalStore } from 'react';
import { scale, ScaleSnapshot } from './service';

/** Live scale state: connection, weight and logs. Re-renders when anything changes. */
export const useScale = (): ScaleSnapshot => useSyncExternalStore(scale.subscribe, scale.getSnapshot);
