// The id of a user's custom activity, made from its name: stable, so saving the same name
// again finds the same row.

const CUSTOM_ACTIVITY_ID_PREFIX = 'custom:'
/** Used when the activity's name has no letters or digits to make an id from. */
const FALLBACK_SLUG = 'activity'

/**
 * "Paddle boarding" for user-sam → "custom:user-sam:paddle-boarding". The user id keeps two
 * users' custom activities with the same name from colliding on the primary key.
 */
export function customActivityId(userId: string, activityText: string): string {
  const slug = activityText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${CUSTOM_ACTIVITY_ID_PREFIX}${userId}:${slug || FALLBACK_SLUG}`
}
