// Approximate sunrise and sunset from the NOAA general solar position formula. Accurate to about
// ±15 minutes at UK latitudes, which is plenty for "will it be light on my ride home?".
// No polar-day handling: the mock only covers the UK.
import { DateTime } from 'luxon'
import { LONDON_ZONE } from '@/core/time/local-time'

const DEGREES_TO_RADIANS = Math.PI / 180
/** The sun's centre is 0.833° below the horizon at sunrise (refraction + solar radius). */
const SUNRISE_ZENITH_DEGREES = 90.833
const MINUTES_PER_DEGREE_OF_LONGITUDE = 4
const SOLAR_NOON_AT_GREENWICH_UTC_MINUTES = 720
const DAYS_PER_YEAR = 365
const HALF_HOUR_MINUTES = 30

export interface GeoPoint {
  lat: number
  lon: number
}

export interface SunTimes {
  sunrise: DateTime
  sunset: DateTime
}

function fractionalYearRadians(dayOfYear: number): number {
  return ((2 * Math.PI) / DAYS_PER_YEAR) * (dayOfYear - 1)
}

function equationOfTimeMinutes(fractionalYearRad: number): number {
  return (
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(fractionalYearRad) -
      0.032077 * Math.sin(fractionalYearRad) -
      0.014615 * Math.cos(2 * fractionalYearRad) -
      0.040849 * Math.sin(2 * fractionalYearRad))
  )
}

function solarDeclinationRadians(fractionalYearRad: number): number {
  return (
    0.006918 -
    0.399912 * Math.cos(fractionalYearRad) +
    0.070257 * Math.sin(fractionalYearRad) -
    0.006758 * Math.cos(2 * fractionalYearRad) +
    0.000907 * Math.sin(2 * fractionalYearRad) -
    0.002697 * Math.cos(3 * fractionalYearRad) +
    0.00148 * Math.sin(3 * fractionalYearRad)
  )
}

/** Degrees the earth turns between sunrise and solar noon. */
function sunriseHourAngleDegrees(latDegrees: number, declination: number): number {
  const lat = latDegrees * DEGREES_TO_RADIANS
  const cosHourAngle =
    Math.cos(SUNRISE_ZENITH_DEGREES * DEGREES_TO_RADIANS) /
      (Math.cos(lat) * Math.cos(declination)) -
    Math.tan(lat) * Math.tan(declination)
  const clamped = Math.min(1, Math.max(-1, cosHourAngle))
  return Math.acos(clamped) / DEGREES_TO_RADIANS
}

/** Sunrise and sunset (in London time) for the London calendar date of `day`. */
export function sunTimes(point: GeoPoint, day: DateTime): SunTimes {
  const localDay = day.setZone(LONDON_ZONE)
  const fractionalYearRad = fractionalYearRadians(localDay.ordinal)
  const hourAngle = sunriseHourAngleDegrees(point.lat, solarDeclinationRadians(fractionalYearRad))
  const solarNoonMinutes =
    SOLAR_NOON_AT_GREENWICH_UTC_MINUTES -
    MINUTES_PER_DEGREE_OF_LONGITUDE * point.lon -
    equationOfTimeMinutes(fractionalYearRad)
  const halfDayMinutes = MINUTES_PER_DEGREE_OF_LONGITUDE * hourAngle
  const utcMidnight = DateTime.fromObject(
    { year: localDay.year, month: localDay.month, day: localDay.day },
    { zone: 'utc' },
  )
  const atUtcMinutes = (minutes: number) =>
    utcMidnight.plus({ minutes: Math.round(minutes) }).setZone(LONDON_ZONE)
  return {
    sunrise: atUtcMinutes(solarNoonMinutes - halfDayMinutes),
    sunset: atUtcMinutes(solarNoonMinutes + halfDayMinutes),
  }
}

/** An hour counts as daylight when its midpoint falls between sunrise and sunset. */
export function isDaylightDuringHour(point: GeoPoint, hourStart: DateTime): boolean {
  const midHour = hourStart.plus({ minutes: HALF_HOUR_MINUTES }).toMillis()
  const { sunrise, sunset } = sunTimes(point, hourStart)
  return midHour >= sunrise.toMillis() && midHour < sunset.toMillis()
}
