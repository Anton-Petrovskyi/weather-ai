// Turns a thrown server-function error into a short line for an inline error message.

const FALLBACK_MESSAGE = 'Something went wrong.'

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message !== '') return error.message
  return FALLBACK_MESSAGE
}
