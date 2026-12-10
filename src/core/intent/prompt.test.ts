import { describe, expect, it } from 'vitest'
import { buildIntentPrompt, MAX_RECENT_MESSAGES, type PromptInput } from './prompt'

function buildInput(overrides: Partial<PromptInput> = {}): PromptInput {
  return {
    today: 'Tuesday 15 June 2027, 16:05',
    placeLabels: ['home', 'work'],
    activities: [
      { id: 'umbrella', name: 'Umbrella' },
      { id: 'cycling', name: 'Cycling commute' },
      { id: 'climbing', name: 'Outdoor climbing' },
    ],
    recentUserMessages: [],
    message: 'Will I need an umbrella tomorrow?',
    ...overrides,
  }
}

function userMessages(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `turn ${index + 1}`)
}

describe('buildIntentPrompt', () => {
  it('includes today, the place labels, the activity ids and the message', () => {
    const { prompt } = buildIntentPrompt(buildInput())
    expect(prompt).toContain('Tuesday 15 June 2027, 16:05')
    expect(prompt).toContain('home, work')
    expect(prompt).toContain('umbrella')
    expect(prompt).toContain('climbing (Outdoor climbing)')
    expect(prompt).toContain('other')
    expect(prompt).toContain('Message: Will I need an umbrella tomorrow?')
  })

  it('keeps only the last MAX_RECENT_MESSAGES user messages', () => {
    const { prompt } = buildIntentPrompt(buildInput({ recentUserMessages: userMessages(6) }))
    expect(MAX_RECENT_MESSAGES).toBe(4)
    expect(prompt).not.toContain('turn 1\n')
    expect(prompt).not.toContain('turn 2\n')
    for (const kept of ['turn 3', 'turn 4', 'turn 5', 'turn 6']) expect(prompt).toContain(kept)
  })

  it('leaves out the earlier-messages section when there are none', () => {
    expect(buildIntentPrompt(buildInput()).prompt).not.toContain('earlier messages')
  })

  it('tells the model to extract only, never answer or invent weather', () => {
    const { system } = buildIntentPrompt(buildInput())
    expect(system).toMatch(/never answer/i)
    expect(system).toMatch(/never invent/i)
  })

  it('contains no forecast values or coordinates', () => {
    const { system, prompt } = buildIntentPrompt(buildInput())
    const text = `${system}\n${prompt}`
    expect(text).not.toMatch(/\d\s*(%|°|mph\b|mm\b)/)
    expect(text).not.toMatch(/-?\d{1,3}\.\d{3,}/)
  })

  it('keeps the system prompt identical across requests (cache friendly)', () => {
    const first = buildIntentPrompt(buildInput())
    const second = buildIntentPrompt(buildInput({ message: 'beach saturday?', placeLabels: [] }))
    expect(second.system).toBe(first.system)
    expect(second.prompt).toContain('Saved places: none')
  })

  it('names the offered activity right after "Is this a regular thing?", and nothing else', () => {
    const { prompt } = buildIntentPrompt(buildInput({ offeredActivity: 'cycling' }))
    expect(prompt).toContain('Assistant just asked: is cycling a regular thing?')
    expect(buildIntentPrompt(buildInput()).prompt).not.toContain('Assistant just asked')
  })

  it('names the alert the user just got by activity, time and day only', () => {
    const alertContext = {
      kind: 'rain',
      activityName: 'soccer',
      time: '09:00',
      day: 'today',
    } as const
    const { prompt } = buildIntentPrompt(buildInput({ alertContext }))
    expect(prompt).toContain(
      'Context: the user just got a rain alert for their soccer at 09:00 today.',
    )
    expect(buildIntentPrompt(buildInput()).prompt).not.toContain('Context:')
  })

  it('calls an all-clear an all-clear', () => {
    const alertContext = {
      kind: 'all_clear',
      activityName: 'cycling',
      time: '17:00',
      day: 'today',
    } as const
    const { prompt } = buildIntentPrompt(buildInput({ alertContext }))
    expect(prompt).toContain(
      'Context: the user just got an all-clear for their cycling at 17:00 today.',
    )
  })

  it('explains bestTime and alert follow-ups with examples', () => {
    const { system } = buildIntentPrompt(buildInput())
    expect(system).toContain('"bestTime":true')
    expect(system).toContain('what time should I pick?')
    expect(system).toContain('"time":"18:00"')
  })

  it('explains change_routine with examples', () => {
    const { system } = buildIntentPrompt(buildInput())
    expect(system).toContain('change_routine')
    expect(system).toContain('"shiftMinutes":-60')
  })
})
