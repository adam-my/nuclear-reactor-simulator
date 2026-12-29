import { Alarm } from "@/simulation/plant";

export type StatusMatrixProps = {
    cells: Alarm[];
    columns: number;
}

export default function StatusMatrix({ cells, columns }: StatusMatrixProps) {
  return (
    <div className="status-matrix" style={{ gridTemplateColumns: `repeat(${columns}, 70px)` }}>
      {cells.map((cell, index) => (
        <div key={index} data-tip={cell.help} className={`status-cell ${cell.state} ${cell.steady ? 'steady' : ''}`}>
          {cell.label}
        </div>
      ))}
    </div>
  );
}
