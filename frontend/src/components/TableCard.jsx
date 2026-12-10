export default function TableCard({ title, headers, rows, rowMeta, collapsible, isCollapsed, onToggle }) {
  if (collapsible) {
    return (
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button
            type="button"
            className="text-button"
            style={{ 
              padding: "0.2rem 0.6rem", 
              fontSize: "0.82rem", 
              fontWeight: 600, 
              color: "var(--clr-primary)", 
              border: "1px solid var(--line-strong)", 
              borderRadius: "var(--radius-sm)",
              background: "var(--panel)", 
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
            onClick={onToggle}
          >
            {isCollapsed ? "Expand" : "Minimize"}
          </button>
        </div>
        {!isCollapsed && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={headers.length}>No records</td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const meta = rowMeta ? rowMeta[idx] : null;
                    if (meta?.isGroupHeader) {
                      return (
                        <tr
                          key={idx}
                          className={`table-group-header-row ${meta.className || ""}`}
                          style={meta.style}
                        >
                          <td colSpan={headers.length} style={{ padding: 0, ...(meta.cellStyle || {}) }}>
                            {row[0]}
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr
                        key={idx}
                        className={meta?.className || ""}
                        onClick={meta?.onClick}
                        style={{
                          ...(meta?.onClick ? { cursor: "pointer" } : undefined),
                          ...(meta?.style || {})
                        }}
                      >
                        {row.map((cell, index) => (
                          <td key={index}>{cell ?? "-"}</td>
                        ))}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="panel">
      <h3>{title}</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length}>No records</td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const meta = rowMeta ? rowMeta[idx] : null;
                if (meta?.isGroupHeader) {
                  return (
                    <tr
                      key={idx}
                      className={`table-group-header-row ${meta.className || ""}`}
                      style={meta.style}
                    >
                      <td colSpan={headers.length} style={{ padding: 0, ...(meta.cellStyle || {}) }}>
                        {row[0]}
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr
                    key={idx}
                    className={meta?.className || ""}
                    onClick={meta?.onClick}
                    style={{
                      ...(meta?.onClick ? { cursor: "pointer" } : undefined),
                      ...(meta?.style || {})
                    }}
                  >
                    {row.map((cell, index) => (
                      <td key={index}>{cell ?? "-"}</td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
