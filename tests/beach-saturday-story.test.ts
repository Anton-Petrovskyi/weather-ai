// End-to-end story of "Is Saturday good for the beach in Brighton?" through the chat, with the
// sunny-saturday-brighton scenario: asked on Monday it is a daily-forecast call, asked on the
// Saturday morning it is an hourly one with a best window. Fake LLM, in-memory db, no network.
import { describe, expect, it } from 'vitest'
import { adapterReturning, createChatWorld, DEMO_START } from '@/chat/test-kit'
import { makeIntent } from '@/core/intent/test-intents'
import { parseLocalDateTime } from '@/core/time/local-time'

const BEACH_SATURDAY_BRIGHTON = makeIntent({
  kind: 'activity_check',
  activity: 'beach',
  placeRef: 'Brighton',
  timeRef: 'Saturday',
})
const SATURDAY_MORNING = parseLocalDateTime('2027-06-19T09:00')

async function askAboutTheBeach(now = DEMO_START) {
  const world = createChatWorld(adapterReturning(BEACH_SATURDAY_BRIGHTON), now)
  return world.say('Is Saturday good for the beach in Brighton?')
}

describe('beach on a sunny Saturday in Brighton', () => {
  it('starts on the demo Monday at 08:00', () => {
    expect(DEMO_START.toISO()).toMatch(/^2027-06-14T08:00/)
  })

  it('asked on Monday, judges the daily forecast as likely good', async () => {
    const reply = await askAboutTheBeach()
    expect(reply.trace).toMatchObject({ horizon: 'daily', score: { verdict: 'good' } })
    expect(reply.text).toMatch(
      /^Likely good for the beach on Saturday at Brighton seafront: looks dry/,
    )
  })

  it('asked on Saturday morning, finds the warm 11:00–18:00 window', async () => {
    const reply = await askAboutTheBeach(SATURDAY_MORNING)
    expect(reply.trace).toMatchObject({ horizon: 'hourly', score: { verdict: 'good' } })
    expect(reply.text).toMatch(/^Good for the beach .* at Brighton seafront: dry/)
    expect(reply.text).toContain('best from 11:00 to 18:00')
  })
})
