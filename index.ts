import { createContext, useContext, useReducer, useRef } from "react";

type SimplePick<S> = <K extends keyof S>(key: K) => S[K];
type SimpleMutate<S> = (delta: Partial<S>) => void;
type SimpleDispatch<S> = <R>(action: SimpleAction<S, R>) => Promise<R>;
type SimpleBatch = <R>(executor: () => Promise<R>) => Promise<R>;

export type SimpleAction<State, Return = void> = (params: {
  state: State;
  mutate: SimpleMutate<State>;
  patch: SimpleMutate<State>;
  dispatch: SimpleDispatch<State>;
  batch: SimpleBatch;
}) => Promise<Return>;

export function useSimpleReducer<State>(initState: () => State) {
  const [, update] = useReducer((n) => ++n, 0);

  const stateRef = useRef<State>(null as unknown as State);
  if (stateRef.current == null) {
    stateRef.current = initState();
  }

  const pick: SimplePick<State> = (key) => {
    return stateRef.current[key];
  };

  const patch: SimpleMutate<State> = (delta) => {
    stateRef.current = { ...stateRef.current, ...delta };
  };

  const mutate: SimpleMutate<State> = (delta) => {
    patch(delta);
    update();
  };

  const dispatch: SimpleDispatch<State> = (action) => {
    let needUpdate = false;
    let batchDepth = 0;

    const innerMutate: SimpleMutate<State> = (delta) => {
      patch(delta);
      needUpdate = true;

      if (batchDepth === 0) {
        update();
        needUpdate = false;
      }
    };

    const batch: SimpleBatch = async (executor) => {
      batchDepth++;
      const res = await executor();

      if (--batchDepth === 0 && needUpdate) {
        update();
        needUpdate = false;
      }

      return res;
    };

    const innerDispatch: SimpleDispatch<State> = (action) =>
      action({
        state: stateRef.current,
        mutate: innerMutate,
        patch,
        batch,
        dispatch: innerDispatch,
      });

    return innerDispatch(action);
  };

  return {
    state: stateRef.current,
    pick,
    mutate,
    dispatch,
  };
}

export interface SimpleReducerContext<State> {
  state: State;
  pick: SimplePick<State>;
  mutate: SimpleMutate<State>;
  dispatch: SimpleDispatch<State>;
}

export function buildSimpleReducerContext<State>() {
  const SimpleReducerContext = createContext<SimpleReducerContext<State>>({
    state: {} as any,
    pick: () => null as any,
    mutate: () => void 0,
    dispatch: async () => void 0 as any,
  });

  function useSimpleReducerContext() {
    return useContext(SimpleReducerContext);
  }

  return {
    SimpleReducerContext,
    useSimpleReducerContext,
  };
}
