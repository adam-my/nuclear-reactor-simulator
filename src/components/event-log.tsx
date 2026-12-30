import Terms from "@/components/term";
import { formatClock } from "@/simulation/clock";
import { LogEntry } from "@/simulation/plant";
import { useEffect, useRef } from "react";

const COLORS = { info: "text-lime", warning: "text-yellow", error: "text-red" };

export default function EventLog({ entries }: { entries: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const newest = entries.at(-1)?.id;

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [newest]);

  return (
    <div ref={ref} className="scrn p-3 mt-2 w-70 h-0 grow min-h-60 overflow-y-auto" role="log">
      {entries.map((e) => (
        <p key={e.id} className={`${COLORS[e.level]} leading-5 mb-1`}>[{formatClock(e.time)}] <Terms>{e.text}</Terms></p>
      ))}
    </div>
  );
}
