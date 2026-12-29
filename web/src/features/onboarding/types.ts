export type BusinessType = "retail" | "wholesale" | "ecommerce" | "services" | "food_hospitality" | "other";
export type TeamSizeRange = "solo" | "2_10" | "11_50" | "51_plus";

export type BusinessProfileAnswers = {
  businessType: BusinessType;
  tracksInventory: boolean;
  usesSuppliers: boolean;
  managesFinances: boolean;
  teamSizeRange: TeamSizeRange;
  wantsLoyalty: boolean;
};

export type OnboardingModule = {
  key: string;
  name: string;
  description: string;
  category: string;
};
