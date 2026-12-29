import { fullName, TERM_PATTERN } from "@/simulation/glossary";

/** Text in which every known acronym shows its full name on hover. */
export default function Terms({ children }: { children: string }) {
  // Splitting on a capture group puts the matches at the odd positions.
  return children.split(TERM_PATTERN).map((part, i) =>
    i % 2 ? <span key={i} data-tip={fullName(part)} className="cursor-help">{part}</span> : part);
}
