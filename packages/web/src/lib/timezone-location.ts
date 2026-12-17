export type TimezoneCoords = {
  latitude: number;
  longitude: number;
};

function getOffsetFallbackCoords(timeZone: string): TimezoneCoords {
  const now = new Date();
  const utc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    now.getUTCHours(),
    now.getUTCMinutes(),
    now.getUTCSeconds()
  );
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utc));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const second = Number(parts.find((part) => part.type === "second")?.value ?? 0);
  const asUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    hour,
    minute,
    second
  );
  const offsetHours = (asUtc - utc) / (60 * 60 * 1000);

  return {
    latitude: 45,
    longitude: clamp(offsetHours * 15, -180, 180),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The city a time zone is named after: close enough for daylight, and no location permission needed. */
export async function getTimezoneLocation(timeZone: string): Promise<TimezoneCoords> {
  const known = await import("../data/timezone-coords.json")
    .then((module) => (module.default as unknown as Record<string, [number, number]>)[timeZone])
    .catch(() => undefined);
  return known ? { latitude: known[0], longitude: known[1] } : getOffsetFallbackCoords(timeZone);
}

export function listSupportedTimeZones(): string[] {
  if (typeof Intl.supportedValuesOf === "function") {
    return Intl.supportedValuesOf("timeZone").sort();
  }

  return [
    "UTC",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Asia/Tokyo",
    "Asia/Shanghai",
    "Australia/Sydney",
  ];
}
