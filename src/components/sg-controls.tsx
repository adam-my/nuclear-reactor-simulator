import Pile from "./pile";

export type SGControlsProps = {
    name: string;
};

export default function SGControls({ name }: SGControlsProps) {
    return (
        <div className="flex flex-col items-center">
            <div className="flex gap-3">
                <Pile max={8} value={5} />
                <div className="flex flex-col">
                    <p className="text-lime text-sm">Operational</p>
                    <p className="text-white text-sm">553.15 K</p>
                    <p className="text-white text-sm">400 MWth</p>
                </div>
            </div>
            <p className="text-white mt-2 mb-2 text-sm">{name}</p>
        </div>
    );
}