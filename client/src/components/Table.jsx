import './Table.css';

export function Table({ columns, rows, rowKey = '_id', emptyText = 'No entries found.' }) {
  if (!rows || rows.length === 0) {
    return (
      <div className="surface-panel text-sm text-muted">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="sp-table-wrap">
      <table className="sp-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key}>{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row[rowKey] ?? idx}>
              {columns.map((col) => (
                <td key={col.key} data-label={col.header}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
