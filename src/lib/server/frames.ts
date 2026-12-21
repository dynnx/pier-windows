// Shared by the server version and Pier in a browser (src/lib/web/boot.ts).

/** YouTube refuses to play in a page that does not say where it is. */
export function nameFrames(): void {
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (this: Document, name: string, options?: unknown) {
    const element = create.call(this, name, options as ElementCreationOptions);
    if (element instanceof HTMLIFrameElement)
      element.referrerPolicy = "strict-origin-when-cross-origin";
    return element;
  } as typeof create;
}
