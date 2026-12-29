import type { BusinessProfileAnswers, OnboardingModule } from "./types";

/** Returns available catalog keys recommended from the business profile. */
export function recommendModules(
  answers: BusinessProfileAnswers,
  availableModules: readonly OnboardingModule[],
): string[] {
  const availableKeys = new Set(availableModules.map((module) => module.key));
  const recommended = new Set<string>();

  if (availableKeys.has("sales_management")) recommended.add("sales_management");
  if (availableKeys.has("customer_management")) recommended.add("customer_management");
  if (answers.tracksInventory && availableKeys.has("inventory_management")) {
    recommended.add("inventory_management");
  }
  if (answers.usesSuppliers && availableKeys.has("purchasing")) {
    recommended.add("purchasing");
  }
  if (answers.managesFinances && availableKeys.has("finance")) {
    recommended.add("finance");
  }
  if (answers.teamSizeRange !== "solo" && availableKeys.has("workforce")) {
    recommended.add("workforce");
  }
  if (answers.wantsLoyalty && availableKeys.has("loyalty")) {
    recommended.add("loyalty");
  }
  if (availableKeys.has("business_reporting")) recommended.add("business_reporting");

  return availableModules
    .filter((module) => recommended.has(module.key))
    .map((module) => module.key);
}
