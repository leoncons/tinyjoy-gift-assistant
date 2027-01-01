import { z } from "zod";
import { DEFAULT_HOLD_PLAN, DEFAULT_SCENARIO } from "../defaults";
import { holdPlanSchema, scenarioSchema } from "../validation";
import { createPersistentStore } from "./persistent-store";

export const scenarioStore = createPersistentStore(
  "reversere:scenario",
  // rateIsCustom: false means "follow today's rate" until the rate slider is moved.
  z.object({ scenario: scenarioSchema, rateIsCustom: z.boolean() }),
  { scenario: DEFAULT_SCENARIO, rateIsCustom: false },
);

export const holdPlanStore = createPersistentStore(
  "reversere:hold-plan",
  holdPlanSchema,
  DEFAULT_HOLD_PLAN,
);
