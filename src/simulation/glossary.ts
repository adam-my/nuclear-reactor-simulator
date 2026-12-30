/** Names as in the English version of the EPR documents (UK EPR safety report). */
const TERMS: Record<string, string> = {
  RCP: "Reactor coolant pump",
  ACP: "Auxiliary coolant pump",
  FWV: "Feedwater valve",
  MFWP: "Main feedwater pump",
  EFWP: "Emergency feedwater pump",
  MSIV: "Main steam isolation valve",
  MSB: "Main steam bypass, straight to the condenser",
  MSRT: "Main steam relief train, to the outside air",
  PZR: "Pressurizer",
  CWP: "Circulating water pump",
  EDG: "Emergency diesel generator",
  SI: "Safety injection",
  MHSI: "Medium head safety injection pump, delivers below 85 bar",
  LHSI: "Low head safety injection pump, delivers below 20 bar",
  EBS: "Extra borating system",
  IRWST: "In-containment refuelling water storage tank",
  RHR: "Residual heat removal",
  PSV: "Pressurizer safety valve",
  CHRS: "Containment heat removal system",
  RBWMS: "Reactor boron and water makeup system",
  SG: "Steam generator",
  P: "Control rod bank",
  N: "Shutdown rod bank",
  AO: "Axial offset: how much more power the upper half of the core makes than the lower half",
  Tavg: "Mean temperature of the primary coolant",
  MWth: "Megawatts of heat (thermal)",
  MWe: "Megawatts of electricity",
  Hz: "Hertz: waves per second",
  mHz: "Millihertz: thousandths of a hertz",
  rpm: "Revolutions per minute",
  ppm: "Parts per million",
  pcm: "Per cent mille: one thousandth of a percent of reactivity",
};

/** Matches every glossary term in running text, with its number if it has one. */
export const TERM_PATTERN =
  /\b((?:RCP|FWV|MSIV|MFWP|CWP|SG)(?:-\d)?|P[1-5]|ACP|SI|MHSI|LHSI|EBS|IRWST|RHR|PSV|CHRS|EFWP|MSB|MSRT|PZR|EDG|RBWMS|AO|Tavg|MWth|MWe|rpm|Hz|mHz|ppm|pcm)\b/;

/** Full name of an acronym such as "RCP-2", or undefined if it is not one. */
export function fullName(term: string): string | undefined {
  if (TERMS[term]) return TERMS[term];
  const numbered = term.match(/^(.*?)-?(\d)$/);
  const name = numbered && TERMS[numbered[1]];
  return name ? `${name} ${numbered[2]}` : undefined;
}
