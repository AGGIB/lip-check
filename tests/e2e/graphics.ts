/** Phones take the graphics away from a page when they need them elsewhere. Run `keepContexts` before the page starts. */
export const keepContexts = (): void => {
  const contexts: WebGL2RenderingContext[] = [];
  Object.assign(window, { contexts });
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: unknown) {
    const context = Reflect.apply(original, this, [kind, options]) as RenderingContext | null;
    if (kind === 'webgl2' && context) contexts.push(context as WebGL2RenderingContext);
    return context;
  } as typeof original;
};

/** Takes away all graphics in use; returns how many there were. */
export const takeGraphics = (): number => {
  const { contexts } = window as unknown as { contexts: WebGL2RenderingContext[] };
  const alive = contexts.filter((context) => !context.isContextLost());
  alive.forEach((context) => context.getExtension('WEBGL_lose_context')?.loseContext());
  return alive.length;
};
