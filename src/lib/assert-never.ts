// Exhaustiveness helper for discriminated unions: a compile error if a case is missed.
export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new Error(`${message}: ${JSON.stringify(value)}`)
}
