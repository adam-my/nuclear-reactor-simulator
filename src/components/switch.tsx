export type SwitchProps = {
    active: boolean;
    onChange: (active: boolean) => void;
    label?: string;
};

export default function Switch({ active, onChange, label }: SwitchProps) {
    return (
        <div className="flex" role="group" aria-label={label}>
            <button className={`btn narrow btn-left ${active ? "" : "selected"}`}
                aria-pressed={!active}
                onClick={() => onChange(false)}
            >
                OFF
            </button>
            <button className={`btn narrow btn-right ${active ? "selected" : ""}`}
                aria-pressed={active}
                onClick={() => onChange(true)}
            >
                ON
            </button>
        </div>
    );
}
