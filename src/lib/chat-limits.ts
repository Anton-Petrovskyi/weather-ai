// Chat limits shared by the UI and the server. Plain constants with no imports, so a component
// can use them without pulling server-side code (zod, the db) into the client bundle.

/** The longest message a user can send; the input stops here and the server rejects more. */
export const MAX_MESSAGE_LENGTH = 500
