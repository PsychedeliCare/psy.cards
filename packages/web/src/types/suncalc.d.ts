declare module "suncalc" {
  export interface SunTimes {
    sunrise: Date;
    sunset: Date;
    [key: string]: Date;
  }

  export function getTimes(
    date: Date,
    latitude: number,
    longitude: number
  ): SunTimes;

  /** Altitude and azimuth in radians. */
  export function getPosition(
    date: Date,
    latitude: number,
    longitude: number
  ): { altitude: number; azimuth: number };

  const SunCalc: {
    getPosition: typeof getPosition;
    getTimes: typeof getTimes;
  };

  export default SunCalc;
}
