import { type Mission, MISSIONS, type Training } from "@/simulation/missions";
import { Stars } from "./coach";

type Props = {
  training: Training;
  onMission: (mission: Mission) => void;
  onMenu: () => void;
  /** Stay in the plant as it is, with every control. */
  onStay: () => void;
};

/** Shown when a mission is over, for better or worse. */
export default function Debrief({ training, onMission, onMenu, onStay }: Props) {
  const { mission, failure, stars, lost } = training;
  const following = MISSIONS[MISSIONS.indexOf(mission) + 1];
  const goals = [{ label: "Finish the mission", earned: !failure }, ...mission.challenges.map((c, i) => ({ label: c.label, earned: !failure && !lost[i] }))];
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-10" role="dialog" aria-label={failure ? "Mission failed" : "Mission complete"}>
      <div className="bg-[#777777] border-2 border-[outset] border-black p-6 w-[620px] fit">
        <div className={`scrn p-4 text-center ${failure ? "text-red" : "text-lime"}`}>
          <p className="text-3xl">{failure ? "MISSION FAILED" : "MISSION COMPLETE"}</p>
          <p className="mt-1 text-white">{mission.title}</p>
          {!failure && <p className="mt-2 text-2xl"><Stars earned={stars} /></p>}
        </div>
        {failure ? <><p className="mt-4 font-bold">{failure}</p><p className="mt-2">You were at &quot;{training.task.title}&quot;. It happens to everyone, and here it costs nothing. Smaller steps help, and so does waiting to see what each one does.</p></> : (
          <>
            <div className="mt-4">{goals.map((g) => <p key={g.label} className="mt-1 flex gap-2 items-start"><Stars earned={g.earned ? 1 : 0} total={1} />{g.label}</p>)}</div>
            <p className="mt-4 font-bold">What you know now</p>
            <ul className="list-disc ml-5">{mission.learned.map((l) => <li key={l} className="mt-1">{l}</li>)}</ul>
          </>
        )}
        <div className="flex gap-2 mt-5">
          {!failure && following && <button className="btn flex-1 !px-1 spot" onClick={() => onMission(following)}>Next: {following.title}</button>}
          <button className={`btn flex-1 !px-1 ${failure ? "spot" : ""}`} onClick={() => onMission(mission)}>Try again</button>
          {!failure && <button className="btn flex-1 !px-1" onClick={onStay}>Stay in the plant</button>}
          <button className="btn flex-1 !px-1" onClick={onMenu}>Menu</button>
        </div>
      </div>
    </div>
  );
}
