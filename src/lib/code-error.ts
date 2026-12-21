/** True for text meant for developers ("Cannot read properties of undefined"), or no text at all. */
export function isCodeError(message: string): boolean {
  return (
    !message ||
    /cannot read|undefined|is not a function|typeerror|referenceerror|invoke|unexpected token|^error:|no native/i.test(
      message,
    )
  );
}
