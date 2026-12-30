const TERMS: Record<string, string> = {
  RCP: "Reactor coolant pump",
  ACP: "Auxiliary coolant pump",
  FWV: "Feedwater valve",
  AFP: "Auxiliary feed pump",
  MSV: "Main steam valve",
  TBV: "Turbine bypass valve",
  SRV: "Steam relief valve",
  PZR: "Pressurizer",
  FWP: "Feedwater pump",
  CWP: "Circulating water pump",
  EDG: "Emergency diesel generator",
  SG: "Steam generator",
  CR: "Control rod",
  G: "Control rod group",
  "CR-G": "Control rod group",
  "CR-X": "Control rod safety bank (shutdown only)",
  Tavg: "Mean temperature of the primary coolant",
  SCRAM: "Emergency shutdown: drop all control rods at once",
  MWth: "Megawatts of heat (thermal)",
  MWe: "Megawatts of electricity",
  Hz: "Hertz: waves per second",
  rpm: "Revolutions per minute",
  ppm: "Parts per million",
  pcm: "Per cent mille: one thousandth of a percent of reactivity",
};

/** Matches every glossary term in running text, with its number if it has one. */
export const TERM_PATTERN =
  /\b((?:RCP|FWV|MSV|FWP|CWP|SG)(?:-\d)?|CR-G\d|CR-X|G[1-3]|ACP|AFP|TBV|SRV|PZR|EDG|CR|Tavg|SCRAM|MWth|MWe|rpm|Hz|ppm|pcm)\b/;

/** Full name of an acronym such as "RCP-2", or undefined if it is not one. */
export function fullName(term: string): string | undefined {
  if (TERMS[term]) return TERMS[term];
  const numbered = term.match(/^(.*?)-?(\d)$/);
  const name = numbered && TERMS[numbered[1]];
  return name ? `${name} ${numbered[2]}` : undefined;
}
