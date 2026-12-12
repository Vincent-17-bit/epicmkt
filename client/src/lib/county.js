import { PLACES } from "@epicmkt/shared";

// The region (county, state or province) of a place the shopper chose ("Maseno" -> "Kisumu", "Austin" -> "Texas"), or null when no place is chosen (or it is not in the list).
export const countyOfTown = (town) => PLACES.find((t) => t.name === town)?.county ?? null;
export const regionOfPlace = countyOfTown;
