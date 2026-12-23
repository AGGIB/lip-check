import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

type Whole<P> = ComponentType<P> & {
  /** Fetches it early. Rejects when that did not work; the screen itself tries again when it opens. */
  readonly preload: () => Promise<void>;
};

/**
 * A screen with a download of its own. React.lazy does the same, but its stand-in stays for 300 ms even when the screen
 * was fetched long ago, and that is a blank flash after every first tap on "play". This one is there at once.
 */
export function inOnePiece<P extends object>(fetchScreen: () => Promise<ComponentType<P>>, meanwhile: ReactNode): Whole<P> {
  let fetched: ComponentType<P> | null = null;
  const preload = async (): Promise<void> => {
    fetched ??= await fetchScreen();
  };

  function InOnePiece(props: P): ReactNode {
    const [Screen, setScreen] = useState(() => fetched);
    const [failure, setFailure] = useState<{ readonly reason: unknown } | null>(null);

    useEffect(() => {
      if (Screen) return undefined;
      let left = false;
      preload().then(
        () => {
          if (!left) setScreen(() => fetched);
        },
        (reason: unknown) => {
          if (!left) setFailure({ reason });
        },
      );
      return () => {
        left = true;
      };
    }, [Screen]);

    if (failure) throw failure.reason; // the error boundary around it says what to do
    return Screen ? <Screen {...props} /> : meanwhile;
  }
  return Object.assign(InOnePiece, { preload });
}
