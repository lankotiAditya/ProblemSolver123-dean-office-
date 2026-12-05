import { OfficeDesk } from "./components/OfficeDesk";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MotionConfig } from "framer-motion";
import { Database } from "lucide-react";
import { status } from "./data";
import type { Faculty, Status } from "./data";
import { api, RequestError, browserDemo } from "./api";
import type { Dashboard } from "./api";
import { Rail, TopBar } from "./components/Navigation";
import { Headline, StatStrip } from "./components/Overview";
import { Board } from "./components/Board";
import { PlanPanel, AlertList, Timeline } from "./components/Margin";
import type { Alert } from "./components/Margin";
import { LowerArea } from "./components/LowerArea";
import {
  Drawer,
  ActionDialog,
  Palette,
  Toast,
  MotionLab,
} from "./components/Overlays";
import { RecordsManager } from "./components/RecordsManager";
import type { Entity } from "./api";
import { DatabaseInspector } from "./components/DatabaseInspector";
import type { ToastItem } from "./components/Overlays";
import { installMotion, transitionView, timing } from "./styles/motion";
export default function App() {
  const [data, setData] = useState<Dashboard | null>(null);
  const state = useRef<Dashboard | null>(null);
  state.current = data;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [saveError, setSaveError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<Status | "All">("All");
  const [sort, setSort] = useState<"asc" | "desc">("desc");
  const [hoverMove, setHoverMove] = useState<number | null>(null);
  const [selected, setSelected] = useState<Faculty | null>(null);
  const [action, setAction] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [palette, setPalette] = useState(false);
  const [databaseOpen, setDatabaseOpen] = useState(() =>
    new URLSearchParams(window.location.search).has("database"),
  );
  const [manager, setManager] = useState<{
    entity: Entity;
    id?: number;
  } | null>(() => {
    const value = new URLSearchParams(window.location.search).get("manage");
    return value && ["faculty", "courses", "projects"].includes(value)
      ? { entity: value as Entity }
      : null;
  });
  const [workspace, setWorkspace] = useState(() =>
    new URLSearchParams(window.location.search).get("workspace") === "faculty"
      ? "faculty"
      : "office",
  );
  const [tab, setTab] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [opening, setOpening] = useState(0);
  const [slow, setSlow] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  installMotion(slow ? timing.slow : 1, reduced);
  const notify = useCallback(
    (message: string, undo?: () => void) =>
      setToasts((ts) => [
        ...ts.slice(-2),
        { id: Date.now() + Math.random(), message, undo },
      ]),
    [],
  );
  const view = (fn: () => void) => transitionView(() => flushSync(fn));
  const commit = async (next: Dashboard) => {
    state.current = next;
    const transition = view(() => setData(next));
    await transition?.updateCallbackDone;
  };
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const next = await api<Dashboard>("/api/dashboard");
      setData(next);
      state.current = next;
      setDark(next.theme === "dark");
      document.documentElement.dataset.theme = next.theme;
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function perform(
    path: string,
    payload: Record<string, unknown>,
    message: string,
    allowUndo = true,
  ) {
    if (pending.current || !state.current) return null;
    pending.current = true;
    setBusy(true);
    setSaveError("");
    const current = state.current;
    try {
      const next = await api<Dashboard>(path, {
        ...payload,
        termId: current.term.id,
        expectedVersion: current.version,
      });
      await commit(next);
      notify(
        message,
        allowUndo && next.operationId
          ? () => {
              void undoById(next.operationId!);
            }
          : undefined,
      );
      return next;
    } catch (error) {
      const e = error as RequestError;
      if (e.status === 409) {
        try {
          await commit(
            await api<Dashboard>(`/api/dashboard?term=${current.term.id}`),
          );
        } catch {
          /* Keep the last successfully loaded view if the refresh fails. */
        }
      }
      setSaveError(e.message);
      notify(e.message);
      return null;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function undoById(id: number) {
    return Boolean(
      await perform("/api/undo", { operationId: id }, "Change undone", false),
    );
  }
  const undo = () => {
    const id = state.current?.plan.applied_operation_id;
    if (id) void undoById(id);
  };
  const apply = async () => {
    setHoverMove(null);
    setFilter("All");
    const next = await perform("/api/plans/apply", {}, "Plan applied");
    if (next) setAction(null);
  };
  const changeTerm = async (label: string) => {
    const term = state.current?.terms.find((t) => t.label === label);
    if (!term || pending.current) return;
    pending.current = true;
    setBusy(true);
    setSaveError("");
    try {
      const next = await api<Dashboard>(`/api/dashboard?term=${term.id}`);
      await api("/api/settings", { termId: term.id });
      await commit(next);
      setFilter("All");
      setSelected(null);
      setHoverMove(null);
      setOpening((n) => n + 1);
      notify("Term changed · saved data loaded");
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const toggleTheme = (x = innerWidth / 2, y = 0) => {
    const next = dark ? "light" : "dark";
    const root = document.documentElement;
    root.style.setProperty("--theme-x", `${x}px`);
    root.style.setProperty("--theme-y", `${y}px`);
    root.classList.add("theme-changing");
    const result = transitionView(() =>
      flushSync(() => {
        setDark(next === "dark");
        root.dataset.theme = next;
      }),
    );
    if (result)
      void result.finished
        .catch(() => {})
        .finally(() => root.classList.remove("theme-changing"));
    else {
      root.classList.remove("theme-changing");
      root.animate([{ opacity: 0.75 }, { opacity: 1 }], {
        duration: reduced ? timing.quick : timing.ui,
      });
    }
    void api("/api/settings", { theme: next }).catch((e) =>
      notify("Theme could not be saved. " + e.message),
    );
  };
  const openManager = (entity: Entity, id?: number) => {
    if (pending.current) return;
    setSelected(null);
    setAction(null);
    setDatabaseOpen(false);
    setSaveError("");
    setManager({ entity, id });
  };
  const openPerson = (p: Faculty) => view(() => setSelected(p));
  const closePerson = () => view(() => setSelected(null));
  const openAction = (s: string) => {
    if (pending.current) return;
    if (selected) setSelected(null);
    setSaveError("");
    setAction(s);
  };
  const selectAlert = (a: Alert) => {
    if (a.id === "clash") {
      setTab(0);
      document.getElementById("lower-area")?.scrollIntoView({
        behavior: reduced ? "instant" : "smooth",
        block: "center",
      });
      return;
    }
    setFilter("All");
    setHighlight(a.faculty);
    requestAnimationFrame(() =>
      document.getElementById(`faculty-${a.faculty}`)?.scrollIntoView({
        behavior: reduced ? "instant" : "smooth",
        block: "center",
      }),
    );
  };
  const resolve = () => {
    void perform(
      "/api/timetable/resolve",
      {},
      "Clash resolved · moved to a free slot",
    );
  };
  const confirm = async (
    a: string,
    id: number,
    hours: number,
    title: string,
  ) => {
    if (a === "Apply plan") {
      await apply();
      return;
    }
    if (a === "Export report") {
      const current = state.current;
      if (!current) return;
      const csv =
        "Fictional demo data — IIML research desk\nName,Teaching hours,Research hours,Status\n" +
        current.people
          .map(
            (p) =>
              `"${p.name.replaceAll('"', '""')}",${p.teaching},${p.research},${status(p.teaching)}`,
          )
          .join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "fictional-workload-report.csv";
      link.click();
      URL.revokeObjectURL(url);
      setAction(null);
      notify("Report exported");
      return;
    }
    const next =
      a === "Add project"
        ? await perform(
            "/api/projects",
            { facultyId: id, title },
            "Project added",
          )
        : a === "Assign course"
          ? await perform(
              "/api/courses/assign",
              { facultyId: id, hours },
              "Course assigned",
            )
          : await perform(
              "/api/leave/approve",
              { facultyId: id },
              "Research leave approved",
            );
    if (next) {
      setAction(null);
      if (a === "Add project") setTab(1);
    }
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const navigate = (name: string) => {
    if (["Dashboard", "Approvals"].includes(name)) {
      setWorkspace("office");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (
      ["Faculty workload", "Teaching timetable", "Research pipeline"].includes(
        name,
      )
    )
      flushSync(() => setWorkspace("faculty"));
    if (name === "Teaching timetable" || name === "Research pipeline") {
      setTab(name === "Teaching timetable" ? 0 : 1);
      document
        .getElementById("lower-area")
        ?.scrollIntoView({ behavior: "smooth" });
    } else if (name === "Faculty workload")
      document
        .getElementById("workload")
        ?.scrollIntoView({ behavior: "smooth" });
    else if (name === "Dashboard")
      window.scrollTo({ top: 0, behavior: "smooth" });
    else if (name === "Approvals") openAction("Approve research leave");
    else if (name === "Settings") setDatabaseOpen(true);
    else if (name === "Reports") openAction("Export report");
    else {
      setDatabaseOpen(true);
      notify(`${name} records are available in the database tables`);
    }
  };
  if (!data)
    return (
      <main className="connection-screen">
        <Database size={28} />
        <h1>
          {loading
            ? "Opening the research database…"
            : "The database could not be loaded"}
        </h1>
        <p>
          {loadError || "Loading the saved faculty, projects and approvals."}
        </p>
        {!loading && (
          <button className="button primary" onClick={() => void load()}>
            Try again
          </button>
        )}
      </main>
    );
  const people = data.people,
    projectList = data.projects,
    alerts = data.alerts,
    approval = data.stats.approvals,
    applied = data.plan.status === "Applied",
    moves = data.plan.moves,
    term = data.term.label,
    clash = data.sessions.some((s) => s.clash);
  const preview: Record<number, number> = {};
  if (hoverMove !== null && moves[hoverMove]) {
    const m = moves[hoverMove];
    const from = people.find((p) => p.id === m.from),
      to = people.find((p) => p.id === m.to);
    if (from && to) {
      preview[m.from] = from.teaching - m.hours;
      preview[m.to] = to.teaching + m.hours;
    }
  }
  return (
    <MotionConfig
      reducedMotion={reduced ? "always" : "never"}
      transition={
        reduced
          ? { duration: timing.quick / 1000 }
          : {
              type: "spring",
              stiffness: 220 / (slow ? timing.slow ** 2 : 1),
              damping: 27 / (slow ? timing.slow : 1),
            }
      }
    >
      <a
        className="skip-link"
        href={workspace === "office" ? "#approval-desk" : "#workload"}
      >
        Skip to main content
      </a>
      <Rail navigate={navigate} />
      <main className="stage" aria-busy={busy}>
        {browserDemo && (
          <div
            role="note"
            style={{
              padding: "12px 16px",
              marginBottom: 16,
              border: "1px solid var(--line)",
              borderRadius: 8,
              background: "var(--well)",
              fontSize: 14,
            }}
          >
            Free interactive demo · Changes are saved only in this browser, not
            shared with other visitors.{" "}
            <button
              style={{ textDecoration: "underline", marginLeft: 8 }}
              onClick={() => {
                if (window.confirm("Reset this browser’s fictional demo data?"))
                  void import("./demo/browser-api.mjs")
                    .then(async (module) => {
                      await module.resetDemo();
                      location.reload();
                    })
                    .catch((error) => notify(error.message));
              }}
            >
              Reset my demo
            </button>
          </div>
        )}
        {busy && (
          <div className="saving-indicator" role="status">
            Saving to database…
          </div>
        )}
        {saveError && !action && !manager && (
          <div className="save-error" role="alert">
            {saveError}
            <button onClick={() => setSaveError("")}>Dismiss</button>
          </div>
        )}
        <TopBar
          dark={dark}
          toggleTheme={toggleTheme}
          openPalette={() => setPalette(true)}
          term={term}
          setTerm={(t) => void changeTerm(t)}
          institution={data.institution}
          profile={data.profile}
          terms={data.terms}
          notifications={() => {
            document
              .getElementById("attention")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
            setHighlight(1);
          }}
        />
        {workspace === "office" ? (
          <OfficeDesk
            key={`office-${opening}`}
            data={data}
            busy={busy}
            error={saveError}
            save={perform}
            openDatabase={() => setDatabaseOpen(true)}
            notify={notify}
          />
        ) : (
          <div key={opening}>
            <Headline
              manage={() => openManager("faculty")}
              over={people.filter((p) => p.teaching > 132).length}
              balanced={data.plan.balanced}
              total={people.length}
              applied={applied}
              action={openAction}
              apply={() => openAction("Apply plan")}
              undo={undo}
            />
            <StatStrip
              utilisation={data.stats.utilisation}
              approval={approval}
              activeProjects={data.stats.activeProjects}
              publications={data.stats.publications}
              publicationDelta={data.stats.publicationDelta}
              approvalsThisWeek={data.stats.approvalsThisWeek}
              shownProjects={projectList.length}
            />
            <div className="main-grid">
              <div className="work-column">
                <Board
                  people={people}
                  filter={filter}
                  setFilter={(f) => view(() => setFilter(f))}
                  sort={sort}
                  setSort={(s) => view(() => setSort(s))}
                  preview={preview}
                  open={openPerson}
                  highlight={highlight}
                  manage={() => openManager("faculty")}
                />
                <LowerArea
                  tab={tab}
                  setTab={setTab}
                  clash={clash}
                  resolve={resolve}
                  projects={projectList}
                  onMove={(id, stage) => {
                    void perform(
                      `/api/projects/${id}/stage`,
                      { stage },
                      "Project stage updated",
                    );
                  }}
                  sessions={data.sessions}
                  referenceDate={data.term.reference_date}
                  manage={() => openManager("projects")}
                  editProject={(id) => openManager("projects", id)}
                  add={() => openAction("Add project")}
                />
              </div>
              <aside className="margin-column">
                <PlanPanel
                  moves={moves}
                  balanced={data.plan.balanced}
                  projectedBalanced={data.plan.projectedBalanced}
                  canApply={data.plan.canApply}
                  issue={data.plan.issue}
                  total={people.length}
                  applied={applied}
                  preview={setHoverMove}
                  apply={() => openAction("Apply plan")}
                  undo={undo}
                />
                <AlertList alerts={alerts} select={selectAlert} />
                <Timeline
                  deadlines={data.deadlines}
                  referenceDate={data.term.reference_date}
                  open={(t) =>
                    notify(`${t} · fictional deadline, details in demo report`)
                  }
                />
              </aside>
            </div>
            <footer className="page-footer">
              <span>Made for room to research.</span>
              <button
                className="database-trigger"
                onClick={() => setDatabaseOpen(true)}
              >
                <Database size={14} />
                View database · 32 tables
              </button>
              <span>
                Interactive prototype · All people, projects and figures are
                fictional · TEMP visual identity
              </span>
            </footer>
          </div>
        )}
      </main>
      <Drawer
        person={
          selected ? (people.find((p) => p.id === selected.id) ?? null) : null
        }
        close={closePerson}
        edit={(id) => openManager("faculty", id)}
        action={openAction}
      />
      <ActionDialog
        action={action}
        people={people}
        plan={data.plan}
        leaveRequests={data.leaveRequests}
        busy={busy}
        error={saveError}
        close={() => setAction(null)}
        confirm={confirm}
      />
      <Palette
        open={palette}
        close={() => setPalette(false)}
        commands={[
          ...(["faculty", "courses", "projects"] as const).map((entity) => ({
            label: `Manage ${entity === "projects" ? "research projects" : entity}`,
            detail: "Add, edit and delete saved records",
            run: () => openManager(entity),
          })),
          {
            label: "Approval desk",
            detail: "Review IOMs, documents and office decisions",
            run: () => setWorkspace("office"),
          },
          {
            label: "View database",
            detail: "Inspect all 32 SQLite tables",
            run: () => setDatabaseOpen(true),
          },
          {
            label: "Apply plan",
            detail: "Balance six faculty loads",
            run: () => openAction("Apply plan"),
          },
          {
            label: "Find faculty",
            detail: "Open the workload board",
            run: () => navigate("Faculty workload"),
          },
          {
            label: "Resolve timetable clash",
            detail: "Move the clashing session",
            run: () => {
              setTab(0);
              resolve();
            },
          },
          {
            label: "Research pipeline",
            detail: "View all project stages",
            run: () => navigate("Research pipeline"),
          },
          {
            label: "Switch theme",
            detail: "Light and dark appearance",
            run: () => toggleTheme(),
          },
          {
            label: "Add project",
            detail: "Create a fictional proposal",
            run: () => openAction("Add project"),
          },
          ...people.map((p) => ({
            label: p.name,
            detail: p.area,
            run: () => openPerson(p),
          })),
        ]}
      />
      <RecordsManager
        selection={manager}
        close={() => {
          setManager(null);
          setSaveError("");
        }}
        term={data.term}
        referenceDate={data.term.reference_date}
        version={data.version}
        busy={busy}
        failureMessage={saveError}
        save={async (path, payload, message) => {
          const next = await perform(path, payload, message);
          if (next) {
            setHoverMove(null);
            setFilter("All");
          }
          return Boolean(next);
        }}
        onUndo={undoById}
        undo={data.undo}
      />
      <DatabaseInspector
        open={databaseOpen}
        close={() => setDatabaseOpen(false)}
        version={data.version}
        undo={data.undo}
        onUndo={(id) => void undoById(id)}
      />
      <Toast
        items={toasts}
        dismiss={(id) => setToasts((ts) => ts.filter((t) => t.id !== id))}
      />
      <MotionLab
        replay={() => setOpening((n) => n + 1)}
        slow={slow}
        setSlow={setSlow}
        reduced={reduced}
        setReduced={setReduced}
        newAlert={() => {
          void perform("/api/demo", { action: "new-alert" }, "New alert added");
        }}
        showClash={() => {
          void perform(
            "/api/demo",
            { action: "show-clash" },
            "Timetable clash shown",
          ).then((next) => {
            if (next) {
              setTab(0);
              document
                .getElementById("lower-area")
                ?.scrollIntoView({ behavior: "smooth" });
            }
          });
        }}
      />
    </MotionConfig>
  );
}
