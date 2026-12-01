import { useCallback, useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

/**
 * `useServerFn` for a server function that takes Emith requests (takeGroqRequestFor): when the call
 * ends, the learner's Emith counter (useGroqRequests) is read again at once, wherever it is shown,
 * so it always matches what was taken. The voice-time counter is not touched (it changes on reload).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useEmithServerFn<T extends (...deps: Array<any>) => Promise<any>>(
  serverFn: T,
): (...args: Parameters<T>) => ReturnType<T> {
  const call = useServerFn(serverFn);
  // Read without requiring a provider: a page shown on its own (a preview, a check) still works,
  // it simply has no counter to refresh.
  const queryClient = useContext(QueryClientContext);
  return useCallback(
    (...args: Parameters<T>) => {
      const result = call(...args);
      void Promise.resolve(result)
        .catch(() => undefined)
        .then(() =>
          // Every learner's key ("groq-requests", id); also one not shown right now.
          queryClient?.invalidateQueries({ queryKey: ["groq-requests"], refetchType: "all" }),
        );
      return result;
    },
    [call, queryClient],
  );
}
