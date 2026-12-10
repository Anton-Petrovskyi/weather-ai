import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Duration } from 'luxon'
import { afterEach, describe, expect, it } from 'vitest'
import { FileSimulatedClock } from './file-simulated-clock'
import { writeSimClock } from './sim-clock-store'
import { DEMO_START } from './simulated-clock'

const folders: string[] = []

function clockFilePath(): string {
  const folder = mkdtempSync(join(tmpdir(), 'sim-clock-'))
  folders.push(folder)
  return join(folder, 'sim-clock.json')
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

describe('FileSimulatedClock', () => {
  it('starts at DEMO_START when no time has been stored yet', () => {
    expect(new FileSimulatedClock(clockFilePath()).now().toISO()).toBe(DEMO_START.toISO())
  })

  it('sees a time another process wrote after it was created (demo:reset)', () => {
    const path = clockFilePath()
    const clock = new FileSimulatedClock(path)
    const later = DEMO_START.plus({ hours: 9 })
    writeSimClock(later, path)
    expect(clock.now().toISO()).toBe(later.toISO())
  })

  it('stores what it is advanced to, so a second clock on the same file agrees', () => {
    const path = clockFilePath()
    const advanced = new FileSimulatedClock(path).advance(Duration.fromObject({ minutes: 30 }))
    expect(new FileSimulatedClock(path).now().toISO()).toBe(advanced.toISO())
    expect(advanced.toISO()).toBe(DEMO_START.plus({ minutes: 30 }).toISO())
  })
})
