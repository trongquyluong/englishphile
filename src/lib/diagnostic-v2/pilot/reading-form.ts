import type { ObjectiveForm } from "../types";
import { readingConfirmation, readingRoutes, readingRouting } from "./reading";

export const readingForm: ObjectiveForm = {
  kind: "objective", skill: "READING", publication: "PUBLISHED",
  version: "reading-pilot-1", keyVersion: "reading-key-1", ruleVersion: "reading-routing-1",
  stageOne: readingRouting, routes: readingRoutes, fallback: readingRoutes.MID,
  confirmation: readingConfirmation,
  rules: {
    routeLowMax: 1, routeHighMin: 4, minimumRouteSources: 2, maxPlays: 0,
    decisionLevels: { "reading-low": ["A1", "A2"], "reading-mid": ["B1", "B2"], "reading-high": ["C1", "C2"] },
    levelCuts: {
      A1: { pass: 3, minimumSources: 2, near: 2 }, A2: { pass: 3, minimumSources: 2, near: 2 },
      B1: { pass: 3, minimumSources: 2, near: 2 }, B2: { pass: 3, minimumSources: 2, near: 2 },
      C1: { pass: 3, minimumSources: 2, near: 2 }, C2: { pass: 4, minimumSources: 2, near: 3 },
    },
  },
};
