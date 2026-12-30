export type SliceCell = {
    /** Unique position in the core, unlike the displayed name. */
    id: string;
    name: string;
    fill?: string;
    ink?: string;
    bold?: boolean;
    title?: string;
}

export default function ReactorSlice({ rows }: { rows: SliceCell[][] }) {
    return (
        <div className="flex flex-col items-center monospace">
            {rows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex">
                    {row.map((cell) => (
                        <div
                            key={cell.id}
                            data-tip={cell.title}
                            style={{ backgroundColor: cell.fill, color: cell.ink ?? '#888' }}
                            className={`w-7 h-7 border border-dotted ${cell.bold ? 'border-white font-bold' : 'border-[#888]'} flex justify-center items-center text-[10px]`}
                        >
                            {cell.name}
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

const COLUMNS = "ABCDEFGHJKLMNPRST"; // without I, O and Q, as in the EPR documents

/** Fuel assemblies row by row from the top, named by column letter and row number. Row 1 is at the bottom. */
export function generateSlice(radius: number): { name: string; dx: number; dy: number }[][] {
    const rows = [];
    const half = Math.floor(radius);
    for (let i = -half; i <= half; i++) {
        const row = [];
        for (let j = -half; j <= half; j++) {
            if (Math.hypot(i, j) <= radius) {
                row.push({ name: `${COLUMNS[j + half]}${half - i + 1}`, dx: j, dy: i });
            }
        }
        rows.push(row);
    }
    return rows;
}
