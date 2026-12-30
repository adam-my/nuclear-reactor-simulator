import Terms from "@/components/term";
import { LOW_LEVEL, SteamGenerator } from "@/simulation/steam-generator";
import Pile from "./pile";

export type SGControlsProps = {
    name: string;
    sg: SteamGenerator;
};

function status(sg: SteamGenerator): [string, string] {
    if (sg.isolated) return ["Isolated", "text-yellow"];
    if (sg.level < 0.02) return ["Dry", "text-red"];
    if (sg.level < LOW_LEVEL) return ["Low level", "text-red"];
    if (sg.reliefFlow > 1) return ["Venting", "text-yellow"];
    if (sg.steamFlow > 4) return ["Steaming", "text-lime"];
    return ["Standby", "text-white"];
}

export default function SGControls({ name, sg }: SGControlsProps) {
    const [text, color] = status(sg);
    return (
        <div className="flex flex-col items-center" data-tip={`Water level, steam temperature and heat taken from the reactor coolant.\nSteam pressure: ${sg.pressure.toFixed(1)} bar`}>
            <div className="flex gap-3">
                <Pile max={8} value={Math.round(sg.level * 8)} />
                <div className="flex flex-col w-18">
                    <p className={`${color} text-sm`}>{text}</p>
                    <p className="text-white text-sm">{sg.temp.toFixed(1)} K</p>
                    <p className="text-white text-sm">{Math.max(0, Math.round(sg.heat))} MWth</p>
                    <p className="text-white text-sm">{Math.round(sg.level * 100)}% Level</p>
                </div>
            </div>
            <p className="text-white mt-2 mb-2 text-sm"><Terms>{name}</Terms></p>
        </div>
    );
}
