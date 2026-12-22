import "server-only";
import { type Skill, type Band } from "../types";
import { listeningForm } from "./listening";
import { productiveForm } from "./productive";
import { readingForm } from "./reading-form";

export function pilotForm(skill: Skill, band: Band = "MID") {
  switch (skill) {
    case "LISTENING": return listeningForm;
    case "READING": return readingForm;
    default: return productiveForm(skill, band);
  }
}
