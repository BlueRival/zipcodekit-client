// What a source checks the rows of its database with, before they become answers.

import { z } from 'zod';
import {
  type MultiPolygon,
  TAGS,
  type ZipCounty,
  type ZipPoint,
  type ZipState,
} from './records.ts';

const areas = { landM2: z.number(), waterM2: z.number() };

export const zipPointSchema: z.ZodType<ZipPoint> = z.object({
  zip: z.string(),
  lon: z.number(),
  lat: z.number(),
  ...areas,
  tags: z.array(z.enum(TAGS)),
});

export const zipStateSchema: z.ZodType<ZipState> = z.object({
  state: z.string(),
  fips: z.string(),
  name: z.string(),
  ...areas,
});

export const zipCountySchema: z.ZodType<ZipCounty> = z.object({
  county: z.string(),
  name: z.string(),
  state: z.string(),
  ...areas,
});

export const multiPolygonSchema: z.ZodType<MultiPolygon> = z.object({
  type: z.literal('MultiPolygon'),
  coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])))),
});
