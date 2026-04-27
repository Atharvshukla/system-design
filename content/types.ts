export type DistrictId =
  | "fundamentals"
  | "scalability"
  | "databases"
  | "caching"
  | "messaging"
  | "realworld";

export interface District {
  id: DistrictId;
  name: string;
  tagline: string;
  color: string;
  accent: string;
  center: [number, number];
}

export interface Floor {
  id: string;
  label: string;
  body: string;
}

export interface Chapter {
  slug: string;
  title: string;
  subtitle: string;
  district: DistrictId;
  /** City coords (x, z) on the ground plane */
  position: [number, number];
  /** Building height in world units (~ 2..14) */
  height: number;
  /** Footprint (width, depth) */
  footprint: [number, number];
  /** Visual variant for the building silhouette */
  shape: "tower" | "slab" | "pyramid" | "cluster" | "dome";
  /** One-line teaser shown on hover */
  teaser: string;
  floors: Floor[];
}

export interface CityData {
  districts: District[];
  chapters: Chapter[];
}
