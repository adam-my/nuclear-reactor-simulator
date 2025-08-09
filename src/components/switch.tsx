import { useState } from "react";

export type SwitchProps = {
    active: boolean;
    onChange: (active: boolean) => void;
};

export default function Switch(props: SwitchProps) {
    return (
        <div className="flex">
            <button className={`btn narrow btn-left ${props.active ? "" : "selected"}`}
                onClick={() => {
                    props.onChange(false);
                }}
            >
                OFF
            </button>
            <button className={`btn narrow btn-right ${props.active ? "selected" : ""}`}
                onClick={() => {
                    props.onChange(true);
                }}
            >
                ON
            </button>
        </div>
    );
}