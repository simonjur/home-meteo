// One SVG path for each intensity, from light rain to storm, in image pixels.
export type RadarImage = string[];

export interface Radar {
  time: number; // end of the measurement in milliseconds
  now: RadarImage;
  inAnHour?: RadarImage | undefined;
}
