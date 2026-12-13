import { useCallback, useEffect, useRef } from 'react';

/**
 * Lets a slow request find out that nobody wants its answer any more: the user
 * edited by hand, asked again, or closed the tool.
 */
export function useCancellable(active: boolean) {
  const generation = useRef(0);
  const cancel = useCallback(() => { generation.current++; }, []);
  useEffect(() => cancel, [active, cancel]);
  const begin = useCallback(() => {
    const id = ++generation.current;
    return () => id === generation.current;
  }, []);
  return { begin, cancel };
}
