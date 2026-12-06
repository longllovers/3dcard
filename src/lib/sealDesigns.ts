import type { SealColor, SealStamp } from "./types";

// The picker and the 3D relief use the exact same original vector artwork.
export const WAX_PIGMENTS: Record<SealColor, string> = {
  crimson: "#4d1020", gold: "#87602c", emerald: "#103727",
};

export const SEAL_DESIGNS: Record<SealStamp, { fill: string[]; stroke: string[] }> = {
  star: {
    fill: ["M50 15 56 39 71 29 61 44 85 50 61 56 71 71 56 61 50 85 44 61 29 71 39 56 15 50 39 44 29 29 44 39Z"],
    stroke: ["M50 30V70M30 50H70"],
  },
  tree: {
    fill: ["M50 22C47 32 43 36 37 40L44 39C40 47 35 51 29 55L39 53C34 61 28 65 22 69Q36 72 47 70V80H53V70Q64 72 78 69C72 65 66 61 61 53L71 55C65 51 60 47 56 39L63 40C57 36 53 32 50 22Z", "M50 10 52 16 58 18 52 20 50 26 48 20 42 18 48 16Z"],
    stroke: ["M50 32V66M37 51 47 57M63 51 53 57M33 65 45 66M67 65 55 66"],
  },
  snowflake: {
    fill: ["M50 42 57 46 57 54 50 58 43 54 43 46Z"],
    stroke: ["M50 14V42M50 58V86M19 32 43 46M57 54 81 68M19 68 43 54M57 46 81 32", "M42 21 50 29 58 21M42 79 50 71 58 79M21 43 33 40 30 28M79 57 67 60 70 72M30 72 33 60 21 57M70 28 67 40 79 43"],
  },
  heart: {
    fill: ["M50 74C42 66 24 55 24 42C24 25 43 23 50 37C57 23 76 25 76 42C76 55 58 66 50 74Z"],
    stroke: ["M30 43C29 35 38 31 43 37", "M38 79Q50 89 62 79"],
  },
  deer: {
    fill: ["M46 76 40 65 37 55 35 46 42 48 46 44 54 44 58 48 65 46 63 55 60 65 54 76Z", "M46 76 50 80 54 76 50 73Z"],
    stroke: ["M44 46C42 35 35 30 33 16M35 29 25 24 24 15M34 23 41 17 42 11M56 46C58 35 65 30 67 16M65 29 75 24 76 15M66 23 59 17 58 11", "M42 57 45 59M58 57 55 59M50 64V70"],
  },
};
