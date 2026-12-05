import { downloadApiFile } from "../api";
import { useEffect, useRef, useState } from "react";
import {
  Database,
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Undo2,
} from "lucide-react";
import { api } from "../api";
import { Button } from "./Primitives";
type Table = {
  name: string;
  count: number;
  columns: { name: string; type: string; pk: number; notnull: number }[];
  foreignKeys: { from: string; table: string; to: string }[];
};
type Rows = {
  name: string;
  page: number;
  pageSize: number;
  total: number;
  rows: Record<string, unknown>[];
};
export function DatabaseInspector({
  open,
  close,
  version,
  undo,
  onUndo,
}: {
  open: boolean;
  close: () => void;
  version: number;
  undo: { id: number; message: string } | null;
  onUndo: (id: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tables, setTables] = useState<Table[]>([]);
  const [selected, setSelected] = useState("faculty");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Rows | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError("");
    api<{ tables: Table[] }>("/api/database/tables")
      .then((r) => {
        if (!cancelled) setTables(r.tables);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [open, version, reload]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRows(null);
    setError("");
    api<Rows>(`/api/database/tables/${selected}?page=${page}`)
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selected, page, version, reload]);
  const table = tables.find((t) => t.name === selected);
  const columns = table?.columns ?? [];
  return (
    <dialog
      ref={ref}
      className="database-dialog"
      aria-label="Database tables"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <Database size={20} />
          <span>
            <h2>Database tables</h2>
            <p>Local SQLite · {tables.length} tables · Fictional demo data</p>
          </span>
        </div>
        <button
          className="icon-button"
          aria-label="Close database tables"
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      <div className="database-layout">
        <nav aria-label="Database table list">
          {tables.map((t) => (
            <button
              key={t.name}
              aria-current={selected === t.name ? "true" : undefined}
              onClick={() => {
                setSelected(t.name);
                setPage(1);
              }}
            >
              <span>{t.name}</span>
              <b>{t.count}</b>
            </button>
          ))}
        </nav>
        <section
          className="database-content"
          aria-label={selected + " records"}
        >
          <div className="database-title">
            <div>
              <h3>{selected}</h3>
              <p>
                {table?.count ?? 0} rows · {columns.length} columns
              </p>
            </div>
            <a
              className="button outlined"
              href="/api/database/schema"
              download
              onClick={(event) => {
                event.preventDefault();
                void downloadApiFile(
                  "/api/database/schema",
                  "dean-office-schema.sql",
                ).catch((e) => setError(e.message));
              }}
            >
              <Download size={14} />
              Schema SQL
            </a>
          </div>
          {error ? (
            <div role="alert" className="database-error">
              {error}
              <Button onClick={() => setReload((n) => n + 1)}>Try again</Button>
            </div>
          ) : (
            <>
              <details className="column-details">
                <summary>Columns and relationships</summary>
                <ul>
                  {columns.map((c) => (
                    <li key={c.name}>
                      <strong>{c.name}</strong> · {c.type}{" "}
                      {c.pk ? "· Primary key" : ""}{" "}
                      {c.notnull ? "· Required" : ""}
                      {table?.foreignKeys
                        .filter((k) => k.from === c.name)
                        .map((k) => (
                          <span key={k.table + k.to}>
                            {" "}
                            · References {k.table}.{k.to}
                          </span>
                        ))}
                    </li>
                  ))}
                </ul>
              </details>
              <div
                className="database-table-wrap"
                role="region"
                aria-label={`${selected} table records`}
                tabIndex={0}
                aria-busy={!rows}
              >
                <table>
                  <caption className="sr-only">
                    Stored records in {selected}
                  </caption>
                  <thead>
                    <tr>
                      {columns.map((c) => (
                        <th scope="col" key={c.name}>
                          {c.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows?.rows.map((r, i) => (
                      <tr key={i}>
                        {columns.map((c) => {
                          const value = r[c.name];
                          const text = value === null ? "NULL" : String(value);
                          return (
                            <td key={c.name}>
                              {text.length > 180 ? (
                                <details>
                                  <summary>
                                    {text.slice(0, 80)}… ({text.length}{" "}
                                    characters)
                                  </summary>
                                  <pre>{text}</pre>
                                </details>
                              ) : (
                                text
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows ? (
                  <p className="database-empty">Loading records…</p>
                ) : rows.rows.length === 0 ? (
                  <p className="database-empty">
                    No records in this table yet.
                  </p>
                ) : null}
              </div>
              <div className="database-pagination">
                <span>
                  Page {page} of{" "}
                  {Math.max(1, Math.ceil((rows?.total ?? 0) / 25))} · 25 rows
                  per page
                </span>
                <Button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  aria-label="Previous database page"
                >
                  <ChevronLeft size={15} />
                </Button>
                <Button
                  disabled={!rows || page * 25 >= rows.total}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label="Next database page"
                >
                  <ChevronRight size={15} />
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
      <footer>
        <span>Changes are saved to database/research-desk.sqlite</span>
        {undo && (
          <Button onClick={() => onUndo(undo.id)} title={undo.message}>
            <Undo2 size={14} />
            Undo latest change
          </Button>
        )}
      </footer>
    </dialog>
  );
}
