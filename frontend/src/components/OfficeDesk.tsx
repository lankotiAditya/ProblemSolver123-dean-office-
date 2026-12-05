import { apiResponse, downloadApiFile } from "../api";
import { cloneElement, useEffect, useId, useRef, useState } from "react";
import type { ReactNode, ReactElement } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Download,
  FileCheck2,
  FileText,
  History,
  Inbox,
  Mail,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Upload,
  Wallet,
  X,
  Printer,
  Copy,
  ArrowLeft,
  Paperclip,
} from "lucide-react";
import type { Dashboard, OfficeRequest, OfficeDocument } from "../api";
import { soft, seconds, timing } from "../styles/motion";
import { Ticker } from "./Primitives";
import "../styles/office.css";
const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
const date = (s: string) =>
  new Date(s.slice(0, 10) + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
const editable = ["Received", "Needs information", "Ready for Dean"];
const actionNames: Record<string, string> = {
  file: "Return approved file to branch",
  ready: "Mark ready for Dean",
  approve: "Record Dean approval",
  director: "Forward to Director",
  directorApprove: "Record Director approval",
  directorReturn: "Record Director return",
  signature: "Record paper signature",
  finance: "Forward to Finance",
  purchase: "Forward to Purchase",
  complete: "Record completion",
  return: "Request documents",
  decline: "Decline request",
};
function State({ value }: { value: string }) {
  const good = ["Approved", "Signed", "Completed"].includes(value),
    warning = ["Needs information", "Received"].includes(value);
  return (
    <span
      className={`office-status ${good ? "positive" : warning ? "warning" : "neutral"}`}
    >
      {good ? (
        <CheckCheck size={13} />
      ) : warning ? (
        <CircleAlert size={13} />
      ) : (
        <span className="office-status-dot" />
      )}
      {value}
    </span>
  );
}
function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`office-modal ${wide ? "wide" : ""}`}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="office-modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="office-icon"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="office-field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children as ReactElement<{ id?: string }>, { id })}
    </div>
  );
}
type Save = (
  path: string,
  payload: Record<string, unknown>,
  message: string,
) => Promise<Dashboard | null>;
export function OfficeDesk({
  data,
  busy,
  error,
  save,
  openDatabase,
  notify,
}: {
  data: Dashboard;
  busy: boolean;
  error: string;
  save: Save;
  openDatabase: () => void;
  notify: (m: string) => void;
}) {
  const office = data.office;
  const [selected, setSelected] = useState<number | null>(
    office.requests.find((r) => r.status === "Ready for Dean")?.id ?? null,
  );
  const [search, setSearch] = useState(""),
    [unit, setUnit] = useState("All branches"),
    [filter, setFilter] = useState("For action"),
    [source, setSource] = useState("All sources");
  const [modal, setModal] = useState<
      "intake" | "funds" | "upload" | "decision" | null
    >(null),
    [decision, setDecision] = useState(""),
    [localError, setLocalError] = useState(""),
    [replace, setReplace] = useState<OfficeDocument | null>(null),
    [preview, setPreview] = useState<OfficeDocument | null>(null),
    [mobileDetail, setMobileDetail] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(""),
    [previewText, setPreviewText] = useState("");
  const r = office.requests.find((r) => r.id === selected) ?? null;
  useEffect(() => {
    if (!preview) {
      setPreviewUrl("");
      setPreviewText("");
      return;
    }
    let canceled = false,
      url = "";
    setPreviewText("");
    setLocalError("");
    void apiResponse(`/api/office/documents/${preview.id}`)
      .then(async (res) => {
        if (!res.ok) throw Error("The document could not be opened.");
        const blob = await res.blob();
        if (canceled) return;
        if (
          preview.mime.startsWith("text") ||
          preview.mime === "message/rfc822"
        )
          setPreviewText(await blob.text());
        else {
          url = URL.createObjectURL(blob);
          setPreviewUrl(url);
        }
      })
      .catch((e) => {
        if (!canceled) setLocalError((e as Error).message);
      });
    return () => {
      canceled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [preview]);
  const awaiting = office.requests.filter((r) =>
    [
      "Received",
      "Needs information",
      "Ready for Dean",
      "Approved",
      "Signed",
    ].includes(r.status),
  );
  const ready = office.requests.filter(
      (r) => r.status === "Ready for Dean",
    ).length,
    missing = office.requests.filter((r) => r.missing.length > 0).length,
    director = office.requests.filter(
      (r) => r.status === "With Director",
    ).length;
  const pending = office.requests.filter(
    (r) =>
      r.type === "Seed-money reimbursement" &&
      !["Completed", "Declined"].includes(r.status),
  );
  const filtered = [...office.requests]
    .sort((a, b) => {
      const rank = (s: string) =>
        s === "Ready for Dean"
          ? 0
          : s === "Needs information"
            ? 1
            : s === "Received"
              ? 2
              : s === "Approved"
                ? 3
                : s === "Signed"
                  ? 4
                  : 5;
      return (
        rank(a.status) - rank(b.status) ||
        a.due_on.localeCompare(b.due_on) ||
        a.id - b.id
      );
    })
    .filter(
      (r) =>
        (unit === "All branches" || r.unit === unit) &&
        (source === "All sources" || r.source === source) &&
        (filter === "All requests" ||
          (filter === "For action" && awaiting.includes(r)) ||
          (filter === "With others" &&
            ["With Director", "With Finance", "With Purchase"].includes(
              r.status,
            )) ||
          (filter === "Closed" &&
            ["Completed", "Declined"].includes(r.status))) &&
        `${r.code} ${r.subject} ${r.requester_name} ${r.source_reference}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  function openDecision(action: string) {
    setDecision(action);
    setLocalError("");
    setModal("decision");
  }
  async function send(
    action: string,
    payload: Record<string, unknown>,
    message: string,
    id = r?.id,
  ) {
    setLocalError("");
    const next = await save(
      `/api/office/${action}${action !== "intake" && id ? "/" + id : ""}`,
      payload,
      message,
    );
    if (next) {
      setModal(null);
      if (next.operationId && action === "intake")
        setSelected((next as Dashboard & { requestId: number }).requestId);
      return true;
    }
    return false;
  }
  function downloadCSV() {
    const rows = [
      [
        "Reference",
        "Subject",
        "Branch",
        "Requester",
        "Type",
        "Source",
        "Amount INR",
        "Status",
        "Next action",
        "Due",
      ],
      ...office.requests.map((r) => [
        r.code,
        r.subject,
        r.unit,
        r.requester_name,
        r.type,
        r.source,
        r.amount,
        r.status,
        r.nextAction,
        r.due_on,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "demo-office-register.csv";
    a.click();
    URL.revokeObjectURL(url);
    notify("Register exported");
  }
  const detail = r ? (
    <>
      <div className="office-review-title">
        <div>
          <span className="office-reference">
            {r.code} · {r.unit}
          </span>
          <h2>{r.subject}</h2>
        </div>
        <button
          className="office-icon mobile-back"
          aria-label="Back to inbox"
          onClick={() => setMobileDetail(false)}
        >
          <ArrowLeft size={18} />
        </button>
      </div>
      <div className="office-review-meta">
        <State value={r.status} />
        <strong>{r.amount ? money(r.amount) : "No funds requested"}</strong>
      </div>
      <div className="office-next">
        <span className="office-next-icon">
          <ChevronRight size={20} />
        </span>
        <div>
          <small>Next step</small>
          <strong>{r.nextAction}</strong>
          {r.blockers.length > 1 && (
            <span>{r.blockers.slice(1).join(" · ")}</span>
          )}
        </div>
      </div>
      <section className="office-decisions">
        <h3>
          <ShieldCheck size={16} /> Decision & routing
        </h3>
        <div className="office-action-buttons">
          {editable.includes(r.status) && (
            <>
              {r.status !== "Ready for Dean" && (
                <button
                  className="office-primary"
                  disabled={busy || r.blockers.length > 0}
                  onClick={() => void send("ready", {}, "Request marked ready")}
                >
                  Mark ready for Dean
                </button>
              )}
              <button disabled={busy} onClick={() => openDecision("return")}>
                Request documents
              </button>
            </>
          )}
          {r.status === "Ready for Dean" && (
            <>
              <button
                className="office-primary"
                disabled={
                  busy ||
                  r.blockers.length > 0 ||
                  (!!r.director_required && !r.director_approved)
                }
                onClick={() => openDecision("approve")}
              >
                <Check size={16} /> Record Dean approval
              </button>
              {!r.director_approved && (
                <button
                  disabled={busy || r.blockers.length > 0}
                  onClick={() => openDecision("director")}
                >
                  <Send size={15} /> Forward to Director
                </button>
              )}
            </>
          )}
          {r.status === "With Director" && (
            <>
              <button
                className="office-primary"
                disabled={busy}
                onClick={() => openDecision("directorApprove")}
              >
                Record Director approval
              </button>
              <button
                disabled={busy}
                onClick={() => openDecision("directorReturn")}
              >
                Record Director return
              </button>
            </>
          )}
          {r.status === "Approved" && !!r.paper_signature_required && (
            <button
              className="office-primary"
              disabled={
                busy ||
                !r.documents.some(
                  (d) => d.current && d.checked && d.category === "Signed copy",
                )
              }
              onClick={() => openDecision("signature")}
            >
              Record paper signature
            </button>
          )}
          {["Approved", "Signed"].includes(r.status) &&
            r.type !== "General IOM" && (
              <button
                className="office-primary"
                disabled={
                  busy ||
                  (!!r.paper_signature_required && r.status !== "Signed")
                }
                onClick={() =>
                  openDecision(
                    r.type === "Seed-money reimbursement"
                      ? "finance"
                      : "purchase",
                  )
                }
              >
                <ArrowUpRight size={16} /> Forward to{" "}
                {r.type === "Seed-money reimbursement" ? "Finance" : "Purchase"}
              </button>
            )}
          {["Approved", "Signed"].includes(r.status) &&
            r.type === "General IOM" && (
              <button
                className="office-primary"
                disabled={
                  busy ||
                  (!!r.paper_signature_required && r.status !== "Signed")
                }
                onClick={() => openDecision("file")}
              >
                Return approved file to branch
              </button>
            )}
          {["With Finance", "With Purchase"].includes(r.status) && (
            <button
              className="office-primary"
              disabled={busy}
              onClick={() => openDecision("complete")}
            >
              Record {r.status === "With Finance" ? "payment" : "purchase"}{" "}
              confirmation
            </button>
          )}
          {["Approved", "Signed", "With Finance", "With Purchase"].includes(
            r.status,
          ) && (
            <button disabled={busy} onClick={() => openDecision("return")}>
              Return for clarification
            </button>
          )}
          {[
            "Received",
            "Needs information",
            "Ready for Dean",
            "Approved",
          ].includes(r.status) && (
            <button
              className="office-danger"
              disabled={busy}
              onClick={() => openDecision("decline")}
            >
              Decline
            </button>
          )}
        </div>
        {!!r.paper_signature_required && (
          <p className="office-small">
            Paper signature required: upload and check the signed copy before
            recording it.
          </p>
        )}
        <p className="office-small">
          This local demo records decisions and handoffs. It does not sign
          documents, send email or transfer funds.
        </p>
      </section>
      <dl className="office-facts">
        <div>
          <dt>Requested by</dt>
          <dd>{r.requester_name}</dd>
        </div>
        <div>
          <dt>Request</dt>
          <dd>{r.type}</dd>
        </div>
        <div>
          <dt>Received through {r.source.toLowerCase()}</dt>
          <dd>{r.source_reference}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd>
            {date(r.due_on)}
            {r.director_required ? " · Director approval required" : ""}
            {r.director_approved ? " · Approval recorded" : ""}
          </dd>
        </div>
      </dl>
      {r.description && <p className="office-description">{r.description}</p>}
      {r.account && (
        <div className="office-budget">
          <div>
            <Wallet size={17} />
            <strong>Faculty seed fund</strong>
            <span>{r.account.funding_year}</span>
          </div>
          <p>{r.account.owner_name}</p>
          <div className="office-budget-values">
            <span>
              <small>Allotted</small>
              <strong>{money(r.account.allotted)}</strong>
            </span>
            <span>
              <small>Spent</small>
              <strong>{money(r.account.spent)}</strong>
            </span>
            <span>
              <small>Committed</small>
              <strong>{money(r.account.committed)}</strong>
            </span>
            <span>
              <small>Available</small>
              <strong>{money(r.account.available)}</strong>
            </span>
          </div>
          <small>
            Pending approvals reserve funds. Only a recorded Finance payment
            counts as spent.
          </small>
        </div>
      )}
      <section className="office-documents">
        <div className="office-section-heading">
          <h3>
            <Paperclip size={16} /> Supporting documents
          </h3>
          {(editable.includes(r.status) || r.status === "Approved") && (
            <button
              className="office-text-button"
              onClick={() => {
                setReplace(null);
                setModal("upload");
                setLocalError("");
              }}
            >
              <Plus size={14} /> Add document
            </button>
          )}
        </div>
        {r.required.map((c) => {
          const docs = r.documents.filter((d) => d.current && d.category === c);
          return (
            <div className="office-document-group" key={c}>
              <div className="office-document-category">
                <span>{c}</span>
                <small>
                  {docs.length
                    ? docs.every((d) => d.checked)
                      ? "Checked by office"
                      : "Check required"
                    : "Missing"}
                </small>
              </div>
              {!docs.length ? (
                <div className="office-missing">
                  <CircleAlert size={14} /> Awaiting {c.toLowerCase()}
                </div>
              ) : (
                docs.map((d) => documentRow(d))
              )}
            </div>
          );
        })}
        {r.documents
          .filter((d) => d.current && !r.required.includes(d.category))
          .map((d) => documentRow(d))}
        {r.documents.some((d) => !d.current) && (
          <details className="office-versions">
            <summary>Earlier document versions</summary>
            {r.documents
              .filter((d) => !d.current)
              .map((d) => (
                <button
                  key={d.id}
                  className="office-text-button"
                  onClick={() => setPreview(d)}
                >
                  {d.filename} · v{d.version}
                </button>
              ))}
          </details>
        )}
        <p className="office-small">
          “Checked” records a manual office review. Original files are retained.
        </p>
      </section>
      <div className="office-utilities">
        <button
          onClick={() => {
            const message = `Regarding ${r.code}: ${r.subject}\nPlease provide: ${r.missing.length ? r.missing.join(", ") : "the clarification recorded in the office history"}.\nReference: ${r.source_reference}`;
            void navigator.clipboard
              .writeText(message)
              .then(() => notify("Follow-up text copied"))
              .catch(() =>
                setLocalError(
                  "Copy is unavailable. Select the missing document names above.",
                ),
              );
          }}
        >
          <Copy size={14} /> Copy follow-up
        </button>
        <button onClick={() => window.print()}>
          <Printer size={14} /> Print cover sheet
        </button>
      </div>
      <section className="office-history">
        <h3>
          <History size={16} /> File history
        </h3>
        <ol>
          {r.events.map((e) => (
            <li key={e.id}>
              <span className="office-history-dot" />
              <div>
                <strong>{e.action}</strong>
                <p>{e.note}</p>
                <small>
                  {date(e.created_at)} · Demo office record · {e.to_status}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  ) : (
    <div className="office-empty">
      <Inbox size={32} />
      <h2>Select a request</h2>
      <p>Review documents, funds and the next decision here.</p>
    </div>
  );
  function documentRow(d: OfficeDocument) {
    return (
      <div className="office-document" key={d.id}>
        <button className="office-doc-open" onClick={() => setPreview(d)}>
          <FileText size={17} />
          <span>
            <strong>{d.filename}</strong>
            <small>
              {d.category} · v{d.version} ·{" "}
              {Math.max(1, Math.round(d.size / 1024))} KB
            </small>
          </span>
        </button>
        <div>
          {(editable.includes(r!.status) ||
            (r!.status === "Approved" && d.category === "Signed copy")) && (
            <>
              <button
                disabled={busy}
                aria-pressed={!!d.checked}
                className={`office-doc-check ${d.checked ? "checked" : ""}`}
                aria-label={`${d.checked ? "Uncheck" : "Check"} ${d.filename}`}
                title={
                  d.checked ? "Remove office check" : "Mark checked by office"
                }
                onClick={() =>
                  void save(
                    `/api/office/check/${r!.id}`,
                    { documentId: d.id },
                    d.checked ? "Document check removed" : "Document checked",
                  )
                }
              >
                {d.checked ? <CheckCheck size={17} /> : <Check size={17} />}
              </button>
              <button
                className="office-icon"
                aria-label={`Replace ${d.filename}`}
                onClick={() => {
                  setReplace(d);
                  setModal("upload");
                }}
              >
                <Upload size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="office-desk" id="approval-desk">
      <motion.header
        className="office-hero"
        initial={{ opacity: 0, y: 16, filter: "blur(5px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={soft}
      >
        <div>
          <div className="office-context">
            <span className="office-live-dot" /> Approval desk{" "}
            <span>· Demo data</span>
          </div>
          <h1>
            {ready === 1 ? "One file is" : `${ready} files are`} ready for your
            decision.
          </h1>
          <p>
            {missing} requests need documents. Clear the gaps, record the
            decision, keep the file moving.
          </p>
        </div>
        <button
          className="office-primary"
          onClick={() => {
            setLocalError("");
            setModal("intake");
          }}
        >
          <Plus size={17} /> Register request
        </button>
      </motion.header>
      <div className="office-workspace-tools">
        <div className="office-workspace-label">
          <Inbox size={16} /> Document register
        </div>
        <div>
          <button onClick={() => setModal("funds")}>
            <Wallet size={15} /> Seed funds
          </button>
          <button onClick={downloadCSV}>
            <Download size={15} /> Export register
          </button>
        </div>
      </div>
      <motion.div
        className="office-stats"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...soft, delay: seconds(timing.ui) }}
      >
        {[
          {
            label: "Ready for Dean",
            n: ready,
            detail: "Documents checked",
            icon: FileCheck2,
          },
          {
            label: "Need documents",
            n: missing,
            detail: "Follow up with the requester",
            icon: Paperclip,
          },
          {
            label: "With Director",
            n: director,
            detail: "Decision to be recorded",
            icon: Send,
          },
          {
            label: "Open reimbursements",
            n: pending.reduce((s, r) => s + r.amount, 0),
            detail: `${pending.length} faculty requests`,
            icon: Wallet,
          },
        ].map((s, i) => (
          <div key={s.label}>
            <span>
              <s.icon size={16} />
              {s.label}
            </span>
            <strong>
              {i === 3 ? "₹" : ""}
              <Ticker
                value={s.n}
                formatted={i === 3 ? s.n.toLocaleString("en-IN") : undefined}
              />
            </strong>
            <small>{s.detail}</small>
          </div>
        ))}
      </motion.div>
      <div className="office-layout">
        <section
          className="office-inbox"
          id="attention"
          aria-label="Request inbox"
        >
          <div className="office-inbox-heading">
            <div>
              <h2>Incoming & in motion</h2>
              <p>One register across three branches.</p>
            </div>
            <span>{office.requests.length} files</span>
          </div>
          <div className="office-filters">
            <label className="office-search">
              <Search size={17} />
              <input
                aria-label="Search requests"
                placeholder="Search files, people or references"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div>
              <label>
                <span className="sr-only">Filter branch</span>
                <select value={unit} onChange={(e) => setUnit(e.target.value)}>
                  {["All branches", ...office.units.map((u) => u.name)].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                <span className="sr-only">Filter source</span>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  {["All sources", "Email", "Hard copy", "Portal"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="office-tabs" aria-label="Request status filters">
            {["For action", "With others", "All requests", "Closed"].map(
              (f) => (
                <button
                  aria-pressed={filter === f}
                  key={f}
                  onClick={() => setFilter(f)}
                >
                  {filter === f && (
                    <motion.span layoutId="office-filter" transition={soft} />
                  )}
                  <span>{f}</span>
                  {f === "For action" && <b>{awaiting.length}</b>}
                </button>
              ),
            )}
          </div>
          <div className="office-list">
            <AnimatePresence initial={false} mode="popLayout">
              {filtered.map((request, index) => (
                <motion.button
                  layout="position"
                  key={request.id}
                  className={`office-request ${selected === request.id ? "selected" : ""}`}
                  aria-pressed={selected === request.id}
                  onClick={() => {
                    setSelected(request.id);
                    setMobileDetail(matchMedia("(max-width: 800px)").matches);
                  }}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, filter: "blur(4px)" }}
                  transition={{
                    ...soft,
                    delay: seconds(Math.min(index, 11) * timing.stagger),
                  }}
                >
                  <div className="office-request-top">
                    <span>
                      {request.code} <b>· {request.unit}</b>
                    </span>
                    <span>
                      {request.amount ? money(request.amount) : "Permission"}
                    </span>
                  </div>
                  <h3>{request.subject}</h3>
                  <p>{request.requester_name}</p>
                  <div className="office-request-bottom">
                    <State value={request.status} />
                    <span>
                      {request.source === "Email" ? (
                        <Mail size={13} />
                      ) : (
                        <ClipboardList size={13} />
                      )}{" "}
                      {request.source}
                    </span>
                    <small>Due {date(request.due_on)}</small>
                  </div>
                  <div className="office-request-next">
                    <ChevronRight size={13} />
                    {request.nextAction}
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
            {!filtered.length && (
              <div className="office-empty">
                <CheckCheck size={30} />
                <h3>No matching files</h3>
                <p>Change the filters or register a request.</p>
              </div>
            )}
          </div>
        </section>
        <motion.aside
          className="office-review desktop-review"
          aria-label="Selected request review"
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...soft, delay: seconds(timing.settle) }}
        >
          {detail}
        </motion.aside>
      </div>
      <footer className="office-footer">
        <span>Every file has a next step.</span>
        <button onClick={openDatabase}>View database · 32 tables</button>
        <span>Fictional local demo · TEMP visual identity</span>
      </footer>
      {mobileDetail && r && (
        <div className="mobile-review">
          <Modal
            title={`Review ${r.code}`}
            close={() => setMobileDetail(false)}
            wide
          >
            {detail}
          </Modal>
        </div>
      )}
      {modal === "intake" && (
        <Modal title="Register request" close={() => setModal(null)} wide>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await send(
                "intake",
                {
                  subject: f.get("subject"),
                  requester: f.get("requester"),
                  type: f.get("type"),
                  unitId: Number(f.get("unit")),
                  facultyId: f.get("faculty"),
                  accountId: office.accounts.find(
                    (a) => a.faculty_id === Number(f.get("faculty")),
                  )?.id,
                  amount: Number(f.get("amount")),
                  source: f.get("source"),
                  sourceReference: f.get("reference"),
                  dueOn: f.get("due"),
                  description: f.get("description"),
                  emailText: f.get("email"),
                  additionalRequired: f.getAll("additional"),
                  directorRequired: f.get("director") === "on",
                  paperSignature: f.get("paper") === "on",
                },
                "Request registered",
                undefined,
              );
            }}
          >
            <IntakeFields data={data} />
            <p className="office-small">
              Email text is saved as an original attachment. For hard copies,
              record the file location and attach a scan after registration.
            </p>
            <ErrorText text={localError || error} />
            <div className="office-modal-footer">
              <button type="button" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="office-primary" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Register request"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "upload" && r && (
        <Modal
          title={replace ? "Replace document" : "Add document"}
          close={() => setModal(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLocalError("");
              const f = new FormData(e.currentTarget),
                file = f.get("file") as File;
              if (!file?.size || file.size > 5 * 1024 * 1024) {
                setLocalError("Choose a file between 1 byte and 5 MB.");
                return;
              }
              try {
                const content = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () =>
                    resolve(String(reader.result).split(",")[1]);
                  reader.onerror = reject;
                  reader.readAsDataURL(file);
                });
                await send(
                  "upload",
                  {
                    category: f.get("category"),
                    filename: file.name,
                    mime:
                      file.type ||
                      (/\.eml$/i.test(file.name)
                        ? "message/rfc822"
                        : "text/plain"),
                    content,
                    replaceId: replace?.id,
                  },
                  "Document saved",
                );
              } catch {
                setLocalError("The file could not be read. Choose it again.");
              }
            }}
          >
            <Field label="Document category">
              <select
                name="category"
                defaultValue={
                  replace?.category ??
                  (r.status === "Approved" ? "Signed copy" : r.missing[0])
                }
              >
                {(replace
                  ? [replace.category]
                  : r.status === "Approved"
                    ? ["Signed copy"]
                    : office.categories
                ).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="File (PDF, PNG, JPG, TXT or EML · up to 5 MB)">
              <input
                type="file"
                name="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.txt,.eml"
              />
            </Field>
            <p className="office-small">
              {replace
                ? "The earlier version remains in the history. The replacement needs a new office check."
                : "Upload the original or a legible scan. An office check is required after upload."}
            </p>
            <ErrorText text={localError || error} />
            <div className="office-modal-footer">
              <button type="button" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="office-primary" disabled={busy}>
                Save document
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "decision" && r && (
        <Modal title={actionNames[decision]} close={() => setModal(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await send(
                decision,
                { note: f.get("note") },
                actionNames[decision],
              );
            }}
          >
            <p className="office-decision-subject">
              {r.code} · {r.subject}
            </p>
            <div className="office-decision-preview">
              <State value={r.status} />
              <ChevronRight size={16} />
              <strong>
                {
                  {
                    approve: "Approved",
                    director: "With Director",
                    directorApprove: "Ready for Dean",
                    directorReturn: "Needs information",
                    signature: "Signed",
                    finance: "With Finance",
                    purchase: "With Purchase",
                    complete: "Completed",
                    file: "Completed",
                    return: "Needs information",
                    decline: "Declined",
                  }[decision]
                }
              </strong>
            </div>
            <Field
              label={
                decision === "complete"
                  ? "Finance payment / purchase confirmation reference"
                  : decision === "signature"
                    ? "Signed copy / signatory reference"
                    : decision === "directorApprove"
                      ? "Director decision reference"
                      : "Decision note or handoff reference"
              }
            >
              <textarea
                name="note"
                required
                maxLength={2000}
                rows={4}
                placeholder={
                  decision === "return"
                    ? `Please provide ${r.missing.join(", ") || "the required clarification"}.`
                    : "Record the decision or reference here."
                }
              />
            </Field>
            {r.account && ["approve", "director"].includes(decision) && (
              <p className="office-small">
                {money(r.amount)} will remain reserved against this seed
                account.
              </p>
            )}
            <p className="office-small">
              Record an authorised decision or a confirmed handoff. This action
              saves an office record only.
            </p>
            <ErrorText text={localError || error} />
            <div className="office-modal-footer">
              <button type="button" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="office-primary" disabled={busy}>
                {actionNames[decision]}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === "funds" && (
        <Modal title="Faculty seed funds" close={() => setModal(null)} wide>
          <p className="office-small">
            Demo allotments for {office.accounts[0]?.funding_year}. Available =
            allotted − spent − committed. All terms share these accounts.
          </p>
          <div className="office-funds-list">
            {data.people.some(
              (p) => !office.accounts.some((a) => a.faculty_id === p.id),
            ) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  await save(
                    "/api/office/account",
                    {
                      facultyId: Number(f.get("faculty")),
                      amount: Number(f.get("amount")),
                    },
                    "Seed account created",
                  );
                }}
              >
                <h3>Create a seed account</h3>
                <Field label="Faculty">
                  <select name="faculty">
                    {data.people
                      .filter(
                        (p) =>
                          !office.accounts.some((a) => a.faculty_id === p.id),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Allotment (₹)">
                  <input
                    type="number"
                    name="amount"
                    min={0}
                    max={100000000}
                    defaultValue={0}
                    required
                  />
                </Field>
                <button type="submit" disabled={busy}>
                  Create account
                </button>
              </form>
            )}
            {office.accounts.map((a) => (
              <form
                key={a.id}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  await save(
                    `/api/office/allot/${a.id}`,
                    { amount: Number(f.get("amount")) },
                    "Seed allotment updated",
                  );
                }}
              >
                <h3>{a.owner_name}</h3>
                <div>
                  <span>
                    Spent <b>{money(a.spent)}</b>
                  </span>
                  <span>
                    Committed <b>{money(a.committed)}</b>
                  </span>
                  <span>
                    Available <b>{money(a.available)}</b>
                  </span>
                </div>
                <label>
                  Allotted (₹)
                  <input
                    name="amount"
                    type="number"
                    min={a.spent + a.committed}
                    max={100000000}
                    required
                    defaultValue={a.allotted}
                  />
                </label>
                <button type="submit" disabled={busy}>
                  Save allotment
                </button>
              </form>
            ))}
          </div>
          <ErrorText text={error} />
        </Modal>
      )}
      {preview && (
        <Modal
          title={`${preview.category} · version ${preview.version}`}
          close={() => setPreview(null)}
          wide
        >
          <p>{preview.filename}</p>
          {previewText ? (
            <pre className="office-file-text">{previewText}</pre>
          ) : previewUrl ? (
            preview.mime.startsWith("image/") ? (
              <img
                className="office-file-image"
                src={previewUrl}
                alt={preview.filename}
              />
            ) : (
              <iframe
                title={preview.filename}
                className="office-file-pdf"
                src={previewUrl}
              />
            )
          ) : (
            <p>Loading document…</p>
          )}
          <ErrorText text={localError} />
          <div className="office-modal-footer">
            <a
              className="office-download"
              href={`/api/office/documents/${preview.id}`}
              onClick={(event) => {
                event.preventDefault();
                void downloadApiFile(
                  `/api/office/documents/${preview.id}`,
                  preview.filename,
                ).catch((e) => setLocalError(e.message));
              }}
              download={preview.filename}
            >
              <Download size={16} /> Download original
            </a>
            <button onClick={() => setPreview(null)}>Close preview</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function ErrorText({ text }: { text: string }) {
  return text ? (
    <p className="office-error" role="alert">
      {text}
    </p>
  ) : null;
}
function IntakeFields({ data }: { data: Dashboard }) {
  const [type, setType] = useState(data.office.requestTypes[0]),
    [source, setSource] = useState("Email");
  return (
    <div className="office-form-grid">
      <Field label="Subject">
        <input name="subject" required maxLength={180} />
      </Field>
      <Field label="Branch">
        <select name="unit">
          {data.office.units.map((u) => (
            <option value={u.id} key={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Request type">
        <select
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {data.office.requestTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      {type === "Seed-money reimbursement" ? (
        <Field label="Faculty / seed account">
          <select name="faculty" required>
            <option value="">Choose faculty</option>
            {data.office.accounts
              .filter((a) => a.faculty_id)
              .map((a) => (
                <option value={a.faculty_id!} key={a.id}>
                  {a.owner_name} · {money(a.available)} available
                </option>
              ))}
          </select>
        </Field>
      ) : (
        <Field label="Requester">
          <input name="requester" required maxLength={120} />
        </Field>
      )}
      <Field label="Amount requested (₹)">
        <input
          name="amount"
          type="number"
          min={type === "Seed-money reimbursement" ? 1 : 0}
          max={100000000}
          defaultValue={0}
          required
        />
      </Field>
      <Field label="Due date">
        <input
          name="due"
          type="date"
          defaultValue={data.term.reference_date}
          required
        />
      </Field>
      <Field label="Received through">
        <select
          name="source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          {["Email", "Hard copy", "Portal"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field
        label={
          source === "Hard copy"
            ? "Physical file / tray location"
            : "Email or source reference"
        }
      >
        <input name="reference" required maxLength={240} />
      </Field>
      <Field label="Request details">
        <textarea name="description" rows={3} maxLength={2000} />
      </Field>
      {source === "Email" && (
        <Field label="Original email text (optional)">
          <textarea
            name="email"
            rows={3}
            maxLength={10000}
            placeholder="Paste the email here to keep a digital copy."
          />
        </Field>
      )}
      <label className="office-checkbox">
        <input name="director" type="checkbox" /> Director approval is required
        for this request
      </label>
      <label className="office-checkbox">
        <input name="paper" type="checkbox" /> A signed paper copy is required
        before handoff
      </label>
      <label className="office-checkbox">
        <input name="additional" value="Quotation" type="checkbox" /> Require a
        quotation for this request
      </label>
      <p className="office-required-note">
        <FileCheck2 size={16} />{" "}
        {type === "Seed-money reimbursement"
          ? "Required: IOM, bill and proof of payment."
          : type === "Books and resources"
            ? "Required: request letter. Add quotations if the office requires them."
            : "Required: IOM. Supporting documents can be attached after registration."}
      </p>
    </div>
  );
}
