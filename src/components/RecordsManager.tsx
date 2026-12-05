import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Search,
  X,
  UsersRound,
  BookOpen,
  FolderKanban,
  Pencil,
  Trash2,
  ChevronLeft,
  TriangleAlert,
  Check,
  Undo2,
} from "lucide-react";
import { api } from "../api";
import type {
  Assignment,
  CourseRecord,
  Entity,
  FacultyRecord,
  ProjectRecord,
  Records,
} from "../api";
import { Button } from "./Primitives";
type Selection = { entity: Entity; id?: number };
type Draft = {
  name: string;
  departmentId: number;
  research: number;
  title: string;
  programme: string;
  assignments: Assignment[];
  facultyId: number;
  stage: number;
  tag: string;
  dueOn: string;
  featured: boolean;
};
const names = {
  faculty: "Faculty",
  courses: "Courses",
  projects: "Research projects",
};
const singular = {
  faculty: "faculty member",
  courses: "course",
  projects: "project",
};
const stages = [
  "Proposal",
  "Funded",
  "In progress",
  "Under review",
  "Published",
];
export function RecordsManager({
  selection,
  close,
  term,
  referenceDate,
  version,
  busy,
  save,
  onUndo,
  undo,
  failureMessage,
}: {
  selection: Selection | null;
  close: () => void;
  term: { id: number; label: string };
  referenceDate: string;
  version: number;
  busy: boolean;
  save: (
    path: string,
    payload: Record<string, unknown>,
    message: string,
  ) => Promise<boolean>;
  failureMessage: string;
  onUndo: (id: number) => Promise<boolean>;
  undo: { id: number; message: string } | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalogue, setCatalogue] = useState<Records | null>(null);
  const [entity, setEntity] = useState<Entity>("faculty");
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<"list" | "edit" | "create" | "delete">(
    "list",
  );
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingVersion, setEditingVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [replacement, setReplacement] = useState("");
  const initialSelection = useRef<Selection | null>(null);
  const editorTitle = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const active = selection !== null;
  useEffect(() => {
    if (selection) {
      initialSelection.current = selection;
      setEntity(selection.entity);
      setSelected(selection.id ?? null);
      setMode("list");
      setQuery("");
      setError("");
      setNotice("");
      setCatalogue(null);
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [selection]);
  function editRecord(
    item: FacultyRecord | CourseRecord | ProjectRecord | null,
    type: Entity,
    source: Records,
  ) {
    setEditingVersion(source.version);
    setSelected(item?.id ?? null);
    setMode(item ? "edit" : "create");
    setError("");
    setNotice("");
    setReplacement("");
    setDraft({
      name: type === "faculty" && item ? (item as FacultyRecord).name : "",
      departmentId:
        type !== "projects" && item
          ? (item as FacultyRecord | CourseRecord).departmentId
          : (source.departments[0]?.id ?? 1),
      research:
        type === "faculty" && item ? (item as FacultyRecord).research : 80,
      title:
        type !== "faculty" && item
          ? (item as CourseRecord | ProjectRecord).title
          : "",
      programme:
        type === "courses" && item ? (item as CourseRecord).programme : "PGP",
      assignments:
        type === "courses" && item
          ? (item as CourseRecord).assignments.map((a) => ({ ...a }))
          : [],
      facultyId:
        type === "projects" && item
          ? (item as ProjectRecord).facultyId
          : (source.faculty[0]?.id ?? 0),
      stage: type === "projects" && item ? (item as ProjectRecord).stage : 0,
      tag:
        type === "projects" && item
          ? (item as ProjectRecord).tag
          : "New proposal",
      dueOn:
        type === "projects" && item
          ? (item as ProjectRecord).dueOn
          : referenceDate,
      featured:
        type === "projects" && item
          ? Boolean((item as ProjectRecord).featured)
          : true,
    });
    requestAnimationFrame(() => editorTitle.current?.focus());
  }
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true);
    api<Records>(`/api/records?term=${term.id}`)
      .then((data) => {
        if (cancelled) return;
        setCatalogue(data);
        setLoading(false);
        const intent = initialSelection.current;
        if (intent) {
          initialSelection.current = null;
          const item = intent.id
            ? (data[intent.entity].find((r) => r.id === intent.id) ?? null)
            : null;
          if (intent.id && item) editRecord(item, intent.entity, data);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selection, version, term.id, retry]);
  const rows = catalogue ? catalogue[entity] : [];
  const current = rows.find((row) => row.id === selected);
  const filtered = rows.filter((row) =>
    JSON.stringify(row).toLowerCase().includes(query.toLowerCase()),
  );
  const switchTab = (next: Entity) => {
    setEntity(next);
    setMode("list");
    setSelected(null);
    setDraft(null);
    setQuery("");
    setError("");
    setNotice("");
  };
  const patch = (change: Partial<Draft>) =>
    setDraft((d) => (d ? { ...d, ...change } : d));
  async function submit() {
    if (!draft || !catalogue || busy || loading) return;
    setError("");
    const payload =
      entity === "faculty"
        ? {
            name: draft.name,
            departmentId: draft.departmentId,
            research: draft.research,
          }
        : entity === "courses"
          ? {
              title: draft.title,
              departmentId: draft.departmentId,
              programme: draft.programme,
              assignments: draft.assignments,
            }
          : {
              title: draft.title,
              facultyId: draft.facultyId,
              stage: draft.stage,
              tag: draft.tag,
              dueOn: draft.dueOn,
              featured: Number(draft.featured),
            };
    const label =
      entity === "faculty"
        ? "Faculty"
        : entity === "courses"
          ? "Course"
          : "Project";
    const message = `${label} ${mode === "create" ? "added" : "updated"}`;
    const saved = await save(
      `/api/records/${entity}${mode === "edit" ? `/${selected}/update` : ""}`,
      { ...payload, recordsVersion: editingVersion },
      message,
    );
    if (saved) {
      setMode("list");
      setDraft(null);
      setNotice(message);
      setError("");
      requestAnimationFrame(() => search.current?.focus());
    } else {
      setError("The record was not saved. Correct the form and try again.");
      setRetry((n) => n + 1);
    }
  }
  async function remove() {
    if (!current || !catalogue || busy) return;
    setError("");
    const label =
      entity === "faculty"
        ? "Faculty"
        : entity === "courses"
          ? "Course"
          : "Project";
    const saved = await save(
      `/api/records/${entity}/${current.id}/delete`,
      {
        confirmed: true,
        replacementId: replacement ? Number(replacement) : undefined,
        recordsVersion: editingVersion,
      },
      `${label} deleted`,
    );
    if (saved) {
      setMode("list");
      setSelected(null);
      setDraft(null);
      setNotice(`${label} deleted. Undo is available below.`);
      requestAnimationFrame(() => search.current?.focus());
    } else {
      setError(
        "The record was not deleted. Review the linked records and try again.",
      );
      setRetry((n) => n + 1);
    }
  }
  const faculty =
    entity === "faculty" ? (current as FacultyRecord | undefined) : undefined;
  const course =
    entity === "courses" ? (current as CourseRecord | undefined) : undefined;
  const project =
    entity === "projects" ? (current as ProjectRecord | undefined) : undefined;
  const facultyDeleteNeedsReplacement =
    !!faculty && (faculty.links.projects > 0 || faculty.links.scholars > 0);
  return (
    <dialog
      className={`records-dialog ${mode === "list" ? "records-list-mode" : "records-edit-mode"}`}
      ref={dialog}
      aria-label="Manage records"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header className="records-header">
        <div>
          <span className="records-mark">
            <Pencil size={19} />
          </span>
          <div>
            <h2>Manage records</h2>
            <p>{term.label} · Changes are saved to the database</p>
          </div>
        </div>
        <button
          className="icon-button"
          aria-label="Close record manager"
          disabled={busy}
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      <div className="records-tabs" role="tablist" aria-label="Record type">
        {(["faculty", "courses", "projects"] as const).map((type, i) => (
          <button
            key={type}
            role="tab"
            id={`records-tab-${type}`}
            aria-controls="records-panel"
            aria-selected={entity === type}
            tabIndex={entity === type ? 0 : -1}
            onClick={() => !busy && switchTab(type)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                const next = (["faculty", "courses", "projects"] as const)[
                  (i + (e.key === "ArrowRight" ? 1 : 2)) % 3
                ];
                if (!busy) {
                  switchTab(next);
                  document.getElementById(`records-tab-${next}`)?.focus();
                }
              }
            }}
          >
            {type === "faculty" ? (
              <UsersRound size={16} />
            ) : type === "courses" ? (
              <BookOpen size={16} />
            ) : (
              <FolderKanban size={16} />
            )}{" "}
            {names[type]} <span>{catalogue?.[type].length ?? "…"}</span>
          </button>
        ))}
      </div>
      <div
        className="records-workspace"
        id="records-panel"
        role="tabpanel"
        aria-labelledby={`records-tab-${entity}`}
      >
        <section
          className="records-list"
          aria-label={`${names[entity]} records`}
        >
          <div className="records-search">
            <Search size={15} />
            <input
              ref={search}
              aria-label="Search records"
              placeholder={`Find ${names[entity].toLowerCase()}`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button
              disabled={!catalogue || loading || busy}
              onClick={() => catalogue && editRecord(null, entity, catalogue)}
              aria-label={`Add ${singular[entity]}`}
            >
              <Plus size={15} />
              <span>Add</span>
            </Button>
          </div>
          <div
            className="record-list-items"
            tabIndex={0}
            role="region"
            aria-label="Record list"
            aria-busy={loading}
          >
            {!catalogue && loading ? (
              <p className="records-empty">Loading saved records…</p>
            ) : (
              filtered.map((item) => {
                const title = "name" in item ? item.name : item.title;
                return (
                  <button
                    className="record-list-item"
                    key={item.id}
                    aria-pressed={selected === item.id}
                    disabled={busy || loading}
                    onClick={() =>
                      catalogue && editRecord(item, entity, catalogue)
                    }
                  >
                    <span className="record-initial">
                      {entity === "faculty" ? (
                        (item as FacultyRecord).initials
                      ) : entity === "courses" ? (
                        <BookOpen size={16} />
                      ) : (
                        <FolderKanban size={16} />
                      )}
                    </span>
                    <span>
                      <strong>{title}</strong>
                      <small>
                        {entity === "faculty"
                          ? `${(item as FacultyRecord).department} · ${(item as FacultyRecord).teaching} teaching h`
                          : entity === "courses"
                            ? `${(item as CourseRecord).programme} · ${(item as CourseRecord).assignments.length} teaching sections this term`
                            : `${(item as ProjectRecord).owner} · ${stages[(item as ProjectRecord).stage]}`}
                      </small>
                    </span>
                    <Pencil size={13} />
                  </button>
                );
              })
            )}
            {catalogue && filtered.length === 0 && (
              <p className="records-empty">
                {query
                  ? "No records match. Clear your search or add a record."
                  : `No ${names[entity].toLowerCase()} yet. Add the first record above.`}
              </p>
            )}
          </div>
        </section>
        <section
          className="record-editor"
          aria-label="Record editor"
          tabIndex={0}
          aria-busy={busy}
        >
          {error && (
            <div className="record-error" role="alert">
              {failureMessage || error}
              {!catalogue && (
                <Button onClick={() => setRetry((n) => n + 1)}>
                  Try again
                </Button>
              )}
            </div>
          )}
          {catalogue &&
            mode !== "list" &&
            catalogue.version !== editingVersion && (
              <div className="record-error" role="alert">
                A newer change was saved. Reload this record before continuing.
                <Button
                  disabled={busy || loading}
                  onClick={() => editRecord(current ?? null, entity, catalogue)}
                >
                  Reload record
                </Button>
              </div>
            )}
          {notice && (
            <p className="record-notice" role="status">
              <Check size={16} />
              {notice}
            </p>
          )}
          {mode === "list" ? (
            <div className="record-start">
              <span>
                <Pencil size={25} />
              </span>
              <h3>Select a record to edit</h3>
              <p>
                {entity === "faculty"
                  ? "Update profiles and research hours, or add faculty to the workload board."
                  : entity === "courses"
                    ? "Manage the course catalogue and its teaching assignments for this term."
                    : "Manage every project in this term, including those outside the pipeline view."}
              </p>
              <Button
                primary
                disabled={!catalogue || loading || busy}
                onClick={() => catalogue && editRecord(null, entity, catalogue)}
              >
                <Plus size={15} />
                Add {singular[entity]}
              </Button>
            </div>
          ) : mode === "delete" && current ? (
            <div className="record-delete">
              <Button
                className="small"
                disabled={busy}
                onClick={() => setMode("edit")}
              >
                <ChevronLeft size={14} />
                Back to edit
              </Button>
              <span className="record-delete-icon">
                <Trash2 size={23} />
              </span>
              <h3 ref={editorTitle} tabIndex={-1}>
                Delete {"name" in current ? current.name : current.title}?
              </h3>
              <p>
                {entity === "projects"
                  ? "This removes the project from this term and the research pipeline."
                  : "This deletion applies across every academic term."}{" "}
                You can undo it until a newer change is made.
              </p>
              <div className="delete-impact">
                <h4>What changes</h4>
                {faculty ? (
                  <ul>
                    <li>
                      The faculty profile and all term workloads are deleted.
                    </li>
                    <li>
                      {faculty.links.assignments} teaching assignments and{" "}
                      {faculty.links.sessions} timetable sessions are removed.
                      Courses stay in the catalogue.
                    </li>
                    <li>
                      {faculty.links.publications} publications keep their
                      author’s name and publication details.
                    </li>
                    <li>
                      {faculty.links.leaveRequests} leave requests and their
                      approvals are removed.
                    </li>
                    <li>
                      {faculty.links.projects} project lead roles and{" "}
                      {faculty.links.scholars} scholar supervision records move
                      to the replacement below.
                    </li>
                    <li>
                      {faculty.links.planMoves} proposed course moves are
                      removed.
                    </li>
                  </ul>
                ) : course ? (
                  <ul>
                    <li>
                      {course.links.assignments} teaching assignments across all
                      terms are removed.
                    </li>
                    <li>
                      {course.links.sessions} timetable sessions and{" "}
                      {course.links.planMoves} plan moves are removed.
                    </li>
                    <li>
                      Assigned teaching hours return to each faculty member’s
                      research capacity.
                    </li>
                  </ul>
                ) : project ? (
                  <ul>
                    <li>
                      {project.links.members} project memberships,{" "}
                      {project.links.grants} grants, {project.links.approvals}{" "}
                      approvals and {project.links.deadlines} linked deadlines
                      are removed.
                    </li>
                    <li>
                      {project.links.publications} publications and{" "}
                      {project.links.scholars} scholars are retained, with their
                      project link cleared.
                    </li>
                  </ul>
                ) : null}
              </div>
              {facultyDeleteNeedsReplacement && (
                <label>
                  Replacement owner and supervisor
                  <select
                    required
                    aria-label="Replacement owner and supervisor"
                    value={replacement}
                    onChange={(e) => setReplacement(e.target.value)}
                  >
                    <option value="">Choose a replacement</option>
                    {catalogue?.faculty
                      .filter((f) => f.id !== selected)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="record-form-actions">
                <Button disabled={busy} onClick={() => setMode("edit")}>
                  Keep record
                </Button>
                <Button
                  disabled={
                    busy ||
                    loading ||
                    catalogue?.version !== editingVersion ||
                    (facultyDeleteNeedsReplacement && !replacement)
                  }
                  className="danger-button"
                  onClick={() => void remove()}
                >
                  <Trash2 size={14} />
                  {busy ? "Deleting…" : `Delete ${singular[entity]}`}
                </Button>
              </div>
            </div>
          ) : draft && catalogue ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="record-editor-heading">
                <Button
                  className="small record-back"
                  disabled={busy || loading}
                  onClick={() => {
                    setMode("list");
                    setDraft(null);
                  }}
                >
                  <ChevronLeft size={14} />
                  Records
                </Button>
                <h3 ref={editorTitle} tabIndex={-1}>
                  {mode === "create" ? "Add" : "Edit"} {singular[entity]}
                </h3>
                <p>
                  {entity === "faculty"
                    ? "Profile details apply to every term. Research hours below apply to the selected term."
                    : entity === "courses"
                      ? "Course details apply to every term. Teaching sections below apply to this term only."
                      : "Project details apply to this academic term."}
                </p>
              </div>
              <fieldset disabled={busy || loading}>
                {entity === "faculty" ? (
                  <>
                    <label>
                      Faculty name
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={draft.name}
                        placeholder="Dr. Casey Demo"
                        onChange={(e) => patch({ name: e.target.value })}
                      />
                    </label>
                    <label>
                      Department
                      <select
                        aria-label="Department"
                        value={draft.departmentId}
                        onChange={(e) =>
                          patch({ departmentId: Number(e.target.value) })
                        }
                      >
                        {catalogue.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Research hours this term
                      <input
                        type="number"
                        required
                        min={0}
                        max={600}
                        step={1}
                        value={draft.research}
                        onChange={(e) =>
                          patch({ research: Number(e.target.value) })
                        }
                      />
                    </label>
                    <div className="record-load-preview">
                      <strong>
                        {mode === "create" ? 0 : (faculty?.teaching ?? 0)} h
                        teaching · {draft.research} h research
                      </strong>
                      <p>
                        {mode === "create"
                          ? "New faculty start with no courses. Assign courses from the Courses tab. A workload is created in every term."
                          : "Teaching hours are calculated from course assignments. Edit those on the Courses tab."}
                      </p>
                    </div>
                  </>
                ) : entity === "courses" ? (
                  <>
                    <label>
                      Course title
                      <input
                        required
                        maxLength={160}
                        value={draft.title}
                        onChange={(e) => patch({ title: e.target.value })}
                      />
                    </label>
                    <div className="record-field-pair">
                      <label>
                        Department
                        <select
                          aria-label="Department"
                          value={draft.departmentId}
                          onChange={(e) =>
                            patch({ departmentId: Number(e.target.value) })
                          }
                        >
                          {catalogue.departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Programme
                        <input
                          required
                          maxLength={40}
                          value={draft.programme}
                          onChange={(e) => patch({ programme: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="assignment-heading">
                      <h4>Teaching this term</h4>
                      <Button
                        disabled={!catalogue.faculty.length}
                        onClick={() =>
                          patch({
                            assignments: [
                              ...draft.assignments,
                              {
                                facultyId: catalogue.faculty[0]?.id ?? 0,
                                hours: 12,
                                section: String(draft.assignments.length + 1),
                              },
                            ],
                          })
                        }
                      >
                        <Plus size={14} />
                        Add section
                      </Button>
                    </div>
                    {draft.assignments.length === 0 && (
                      <p className="assignment-empty">
                        No teaching assignment. The course will remain in the
                        catalogue until you add a section.
                      </p>
                    )}
                    {draft.assignments.map((a, i) => (
                      <div className="assignment-editor" key={i}>
                        <label>
                          Faculty for section {i + 1}
                          <select
                            aria-label={`Faculty for section ${i + 1}`}
                            value={a.facultyId}
                            onChange={(e) =>
                              patch({
                                assignments: draft.assignments.map((item, j) =>
                                  j === i
                                    ? {
                                        ...item,
                                        facultyId: Number(e.target.value),
                                      }
                                    : item,
                                ),
                              })
                            }
                          >
                            {catalogue.faculty.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="assignment-fields">
                          <label>
                            Section
                            <input
                              aria-label={`Section ${i + 1} name`}
                              required
                              maxLength={12}
                              value={a.section}
                              onChange={(e) =>
                                patch({
                                  assignments: draft.assignments.map(
                                    (item, j) =>
                                      j === i
                                        ? { ...item, section: e.target.value }
                                        : item,
                                  ),
                                })
                              }
                            />
                          </label>
                          <label>
                            Teaching hours
                            <input
                              aria-label={`Teaching hours for section ${i + 1}`}
                              type="number"
                              min={1}
                              max={360}
                              step={1}
                              required
                              value={a.hours}
                              onChange={(e) =>
                                patch({
                                  assignments: draft.assignments.map(
                                    (item, j) =>
                                      j === i
                                        ? {
                                            ...item,
                                            hours: Number(e.target.value),
                                          }
                                        : item,
                                  ),
                                })
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Remove section ${i + 1}`}
                            onClick={() =>
                              patch({
                                assignments: draft.assignments.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <p className="assignment-preview">
                          {(() => {
                            const person = catalogue.faculty.find(
                              (f) => f.id === a.facultyId,
                            );
                            const old = (course?.assignments ?? [])
                              .filter((old) => old.facultyId === a.facultyId)
                              .reduce((n, r) => n + r.hours, 0);
                            const next = draft.assignments
                              .filter((r) => r.facultyId === a.facultyId)
                              .reduce((n, r) => n + r.hours, 0);
                            return person
                              ? `${person.name}: ${person.teaching - old + next} h teaching · ${person.research + old - next} h research after saving`
                              : "";
                          })()}
                        </p>
                      </div>
                    ))}
                    {mode === "edit" && course && course.links.sessions > 0 && (
                      <p className="record-scope-note">
                        Existing section IDs keep their timetable sessions.
                        Removing a section also removes its sessions and
                        proposed plan moves.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      Project title
                      <input
                        required
                        minLength={3}
                        maxLength={160}
                        value={draft.title}
                        onChange={(e) => patch({ title: e.target.value })}
                      />
                    </label>
                    <label>
                      Project owner
                      <select
                        required
                        aria-label="Project owner"
                        value={draft.facultyId}
                        onChange={(e) =>
                          patch({ facultyId: Number(e.target.value) })
                        }
                      >
                        {catalogue.faculty.length === 0 && (
                          <option value="">Add a faculty member first</option>
                        )}
                        {catalogue.faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="record-field-pair">
                      <label>
                        Stage
                        <select
                          aria-label="Stage"
                          value={draft.stage}
                          onChange={(e) =>
                            patch({ stage: Number(e.target.value) })
                          }
                        >
                          {stages.map((s, i) => (
                            <option key={s} value={i}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Due date
                        <input
                          required
                          type="date"
                          value={draft.dueOn}
                          onChange={(e) => patch({ dueOn: e.target.value })}
                        />
                      </label>
                    </div>
                    <label>
                      Research area
                      <input
                        required
                        maxLength={60}
                        value={draft.tag}
                        onChange={(e) => patch({ tag: e.target.value })}
                      />
                    </label>
                    <label className="record-checkbox">
                      <input
                        type="checkbox"
                        checked={draft.featured}
                        onChange={(e) => patch({ featured: e.target.checked })}
                      />
                      Show this project in the pipeline
                    </label>
                    <div className="record-load-preview">
                      <strong>
                        {stages[draft.stage]} · {draft.dueOn}
                      </strong>
                      <p>
                        Changing project ownership updates project counts.
                        Teaching and research hours stay unchanged.
                      </p>
                    </div>
                  </>
                )}
              </fieldset>
              <div className="record-form-actions">
                {mode === "edit" && (
                  <Button
                    disabled={busy || loading}
                    className="delete-link"
                    onClick={() => {
                      setMode("delete");
                      setError("");
                      setReplacement("");
                      requestAnimationFrame(() => editorTitle.current?.focus());
                    }}
                  >
                    <Trash2 size={14} />
                    Delete {singular[entity]}
                  </Button>
                )}
                <Button
                  disabled={busy || loading}
                  onClick={() => {
                    setMode("list");
                    setDraft(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  primary
                  disabled={
                    busy ||
                    loading ||
                    catalogue.version !== editingVersion ||
                    (entity === "projects" && catalogue.faculty.length === 0)
                  }
                >
                  {busy
                    ? "Saving…"
                    : mode === "create"
                      ? `Add ${singular[entity]}`
                      : "Save changes"}
                </Button>
              </div>
            </form>
          ) : null}
        </section>
      </div>
      <footer className="records-footer">
        {notice && (
          <span className="record-mobile-status" role="status">
            {notice}
          </span>
        )}
        <span>
          {busy
            ? "Saving changes…"
            : loading
              ? "Loading records…"
              : "Fictional demo data · Saved changes survive reloads"}
        </span>
        {undo && (
          <Button
            disabled={busy || loading}
            onClick={() => {
              void onUndo(undo.id).then((success) => {
                if (success) {
                  setMode("list");
                  setDraft(null);
                  setNotice("Latest change undone");
                } else {
                  setError("The change could not be undone.");
                  setRetry((n) => n + 1);
                }
              });
            }}
            title={undo.message}
          >
            <Undo2 size={14} />
            Undo latest change
          </Button>
        )}
      </footer>
    </dialog>
  );
}
