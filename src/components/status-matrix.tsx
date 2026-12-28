export type StatusCell = {
    label: string;
    state: 'success' | 'nominal' | 'warning' | 'error';
}

export type StatusMatrixProps = {
    cells: StatusCell[];
    columns: number;
}

export default function StatusMatrix({ cells, columns }: StatusMatrixProps) {
  return (
    <div className="status-matrix" style={{ gridTemplateColumns: `repeat(${columns}, 70px)` }}>
      {cells.map((cell, index) => (
        <div key={index} className={`status-cell ${cell.state}`}>
          {cell.label}
        </div>
      ))}
    </div>
  );
}
