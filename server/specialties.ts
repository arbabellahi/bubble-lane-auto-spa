import type { BusinessConfig } from "./business.ts";

export const specialtyNote = "By appointment. Starting prices apply to qualifying vehicles. Final pricing and service scope are confirmed before work begins and depend on vehicle size, condition, coverage, and any additional preparation.";
export const quoteConfirmation = "Final pricing and appointment availability require confirmation.";

export const specialtyServices = {
  "Ceramic Window Tint": {
    description: "Ceramic window tint for your side windows and rear glass. Request a quote based on your vehicle and coverage.",
    detail: "Base coverage excludes the windshield, sunroof, and removal of existing tint.",
    cta: "Get a Tint Quote",
  },
  "One-Step Paint Correction": {
    description: "Machine polishing to improve gloss and reduce light swirl marks. Recommended service and final pricing depend on paint condition.",
    detail: "One-step polishing / buffing uses one polishing stage to refine the finish.",
    cta: "Get a Paint Correction Quote",
  },
  "Two-Step Paint Correction": {
    description: "A cutting stage followed by finishing polish for paint that needs more correction. Final pricing follows a review of your vehicle and paint condition.",
    detail: "The first stage addresses more pronounced marks. The finishing stage refines gloss.",
    cta: "Get a Paint Correction Quote",
  },
  "Ceramic Coatings": {
    description: "Professional ceramic coating options based on your vehicle, paint condition, and protection goals.",
    detail: "Tell us how you use and store your vehicle so we can discuss preparation and coverage.",
    cta: "Request a Coating Quote",
  },
};
export type SpecialtyName = keyof typeof specialtyServices;
export const specialtyNames = Object.keys(specialtyServices) as SpecialtyName[];
export function isSpecialty(name: string): name is SpecialtyName {
  return Object.hasOwn(specialtyServices, name);
}
export function specialtyEstimate(price: number | null): string {
  if (price === null) return "Quote required";
  return "Starting at $" + (price / 100).toLocaleString("en-US", {
    minimumFractionDigits: price % 100 === 0 ? 0 : 2, maximumFractionDigits: 2,
  });
}
export function specialtyCatalog(config: BusinessConfig) {
  return Object.fromEntries(specialtyNames.map(name => [name, {
    ...specialtyServices[name], estimate: specialtyEstimate(config.services[name].price),
  }]));
}
export function specialtyCards(config: BusinessConfig, names: SpecialtyName[]) {
  const cards = names.filter(name => config.services[name]?.enabled).map(name => {
    const {description, detail, cta} = specialtyServices[name];
    const price = config.services[name].price;
    const id = name.toLowerCase().replaceAll(" ", "-");
    const priceLabel = price === null ? "Request a Quote" : specialtyEstimate(price);
    return `<article class="specialty-quote-card" id="${id}">
      <h3>${name}</h3><p class="specialty-rate">${priceLabel}</p>
      <p>${description}</p><p class="specialty-scope">${detail}</p>
      <a class="button" href="/?service=${encodeURIComponent(name)}#request" data-request="${name}" aria-label="${cta} for ${name}">${cta}</a>
    </article>`;
  });
  if (!cards.length) return "";
  return `<div class="specialty-quote-grid">${cards.join("\n")}</div><p class="specialty-pricing-note">${specialtyNote}</p>`;
}
