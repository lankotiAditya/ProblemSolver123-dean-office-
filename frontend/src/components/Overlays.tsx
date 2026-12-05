import type { Dashboard } from "../api";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Search,
  ArrowUpRight,
  Check,
  Sparkles,
  Undo2,
  Command,
  SlidersHorizontal,
  RotateCcw,
  Bell,
  CalendarDays,
} from "lucide-react";
import type { Faculty } from "../data";
import { status } from "../data";
import { Avatar, Button, Ticker } from "./Primitives";
import { StatusBadge } from "./Board";
import { soft, timing, seconds } from "../styles/motion";
export function Drawer({
  person,
  edit,
  close,
  action,
}: {
  person: Faculty | null;
  edit: (id: number) => void;
  close: () => void;
  action: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (person) ref.current?.showModal();
    else ref.current?.close();
  }, [person]);
  return (
    <dialog
      aria-label="Faculty details"
      className="drawer"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <AnimatePresence>
        {person && (
          <motion.div
            className="drawer-content"
            initial={{ x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={soft}
          >
            <div className="drawer-top">
              <span>Faculty overview · Demo profile</span>
              <button
                className="icon-button"
                aria-label="Close faculty details"
                onClick={close}
              >
                <X size={19} />
              </button>
            </div>
            <span
              className="drawer-avatar"
              style={{ viewTransitionName: `avatar-${person.id}` }}
            >
              <Avatar initials={person.initials} large />
            </span>
            <h2 style={{ viewTransitionName: `name-${person.id}` }}>
              {person.name}
            </h2>
            <p>{person.area}</p>
            <StatusBadge hours={person.teaching} />
            <div className="drawer-figures">
              <div>
                <Ticker value={person.teaching} />
                <small>Teaching hours</small>
              </div>
              <div>
                <Ticker value={person.research} />
                <small>Research hours</small>
              </div>
            </div>
            <h3>Time for teaching. Space for research.</h3>
            <div className="mini-chart">
              {[88, 104, person.teaching].map((h, i) => (
                <div key={i}>
                  <motion.span
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: Math.min(1, h / 180) }}
                    transition={soft}
                  />
                  <small>{["Term I", "Last term", "This term"][i]}</small>
                  <b>{h} h</b>
                </div>
              ))}
            </div>
            <h3>Courses this term</h3>
            <div className="course-list">
              {person.courses.map((c, i) => (
                <p key={c}>
                  <span>{c}</span>
                  <b>{Math.round(person.teaching / person.courses.length)} h</b>
                  <small>PGP · Section {i + 1}</small>
                </p>
              ))}
            </div>
            <div className="drawer-note">
              <Sparkles size={18} />
              <p>
                {person.teaching > 132
                  ? "A course transfer would protect research time and return this load to a healthy range."
                  : "This load leaves protected time for research. Keep new assignments within the healthy range."}
              </p>
            </div>
            <Button onClick={() => edit(person.id)}>
              Edit faculty profile
            </Button>
            <Button primary onClick={() => action("Assign course")}>
              Assign course <ArrowUpRight size={15} />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
export function ActionDialog({
  action,
  people,
  leaveRequests,
  busy,
  error,
  plan,
  close,
  confirm,
}: {
  action: string | null;
  plan: Dashboard["plan"];
  busy: boolean;
  error: string;
  people: Faculty[];
  leaveRequests: { id: number; facultyId: number; hours: number }[];
  close: () => void;
  confirm: (action: string, id: number, hours: number, title: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState(8);
  const [hours, setHours] = useState(12);
  const [title, setTitle] = useState("New ideas in sustainable business");
  useEffect(() => {
    if (action) {
      setId(
        action === "Approve research leave"
          ? (leaveRequests[0]?.facultyId ?? 5)
          : people.some((p) => p.id === 8)
            ? 8
            : (people[0]?.id ?? 0),
      );
      setHours(
        action === "Approve research leave"
          ? -(leaveRequests[0]?.hours ?? 0)
          : 12,
      );
      ref.current?.showModal();
    } else ref.current?.close();
  }, [action]);
  const person = people.find((p) => p.id === id) ?? people[0];
  const isLoad =
    action === "Assign course" || action === "Approve research leave";
  return (
    <dialog
      aria-label={action ?? "Quick action"}
      ref={ref}
      className="action-dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (action) confirm(action, id, hours, title);
        }}
      >
        <div className="dialog-header">
          <span className="dialog-icon">
            <Sparkles size={21} />
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={19} />
          </button>
        </div>
        <h2>{action}</h2>
        <p>
          {action === "Apply plan"
            ? "Move three course modules to compatible faculty. Review the effect before applying."
            : action === "Export report"
              ? "Download a local CSV snapshot of this fictional workload board."
              : isLoad
                ? "Make an informed change with a live preview of the teaching load."
                : "Keep the research pipeline moving with a new fictional project."}
        </p>
        {action === "Apply plan" ? (
          <div className="dialog-preview">
            <strong>
              {plan.projectedBalanced} faculty within the healthy range
            </strong>
            <span>
              {plan.moves.reduce((n, m) => n + m.hours, 0)} teaching hours
              redistributed · {plan.moves.length} course moves
            </span>
            <div className="preview-line">
              <i style={{ transform: "scaleX(.67)" }} />
            </div>
            <small>
              {plan.issue ??
                `${plan.projectedBalanced} of ${people.length} faculty balanced after this plan.`}
            </small>
          </div>
        ) : (
          <>
            {action !== "Export report" && (
              <>
                <label>
                  {isLoad ? "Faculty member" : "Project owner"}
                  <select
                    value={id}
                    onChange={(e) => {
                      setId(Number(e.target.value));
                      if (action === "Approve research leave")
                        setHours(
                          -(
                            leaveRequests.find(
                              (r) => r.facultyId === Number(e.target.value),
                            )?.hours ?? 0
                          ),
                        );
                    }}
                  >
                    {people
                      .filter(
                        (p) =>
                          action !== "Approve research leave" ||
                          leaveRequests.some((r) => r.facultyId === p.id),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
                {action === "Assign course" && (
                  <label>
                    Teaching hours to assign
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={hours}
                      onChange={(e) => setHours(Number(e.target.value))}
                    />
                  </label>
                )}
                {!isLoad && (
                  <label>
                    Project title
                    <input
                      value={title}
                      required
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            <div className="dialog-preview">
              <strong>
                {action === "Export report"
                  ? `${people.length} faculty · current term`
                  : (person?.name ?? "No faculty available")}
              </strong>
              <span>
                {isLoad
                  ? `${person?.teaching ?? 0} h → ${Math.max(0, (person?.teaching ?? 0) + hours)} h teaching`
                  : "Teaching load stays at " + (person?.teaching ?? 0) + " h"}
              </span>
              <div className="preview-line">
                <i
                  style={{
                    transform: `scaleX(${Math.min(1, ((person?.teaching ?? 0) + (isLoad ? hours : 0)) / 180)})`,
                  }}
                />
              </div>
              <small>
                {isLoad
                  ? status(Math.max(0, (person?.teaching ?? 0) + hours))
                  : "No change to faculty workload"}
              </small>
            </div>
          </>
        )}
        {error && (
          <p className="dialog-save-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <Button type="button" onClick={close}>
            Cancel
          </Button>
          {action === "Approve research leave" &&
            leaveRequests.length === 0 && (
              <p role="status">
                No pending research leave requests in this term.
              </p>
            )}
          <Button
            primary
            type="submit"
            disabled={
              (!person &&
                action !== "Export report" &&
                action !== "Apply plan") ||
              busy ||
              (action === "Apply plan" && !plan.canApply) ||
              (action === "Approve research leave" &&
                leaveRequests.length === 0)
            }
          >
            {action}
          </Button>
        </footer>
      </form>
    </dialog>
  );
}
export type PaletteCommand = { label: string; detail: string; run: () => void };
export function Palette({
  open,
  close,
  commands,
}: {
  open: boolean;
  close: () => void;
  commands: PaletteCommand[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const filtered = commands.filter((c) =>
    (c.label + " " + c.detail).toLowerCase().includes(query.toLowerCase()),
  );
  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      ref.current?.showModal();
    } else ref.current?.close();
  }, [open]);
  return (
    <dialog
      aria-label="Command palette"
      ref={ref}
      className="palette"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setActive((n) => (n + 1) % Math.max(1, filtered.length));
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setActive(
            (n) => (n - 1 + filtered.length) % Math.max(1, filtered.length),
          );
        }
        if (e.key === "Enter") {
          e.preventDefault();
          filtered[active]?.run();
          close();
        }
      }}
    >
      <div className="palette-search">
        <Search size={21} />
        <input
          autoFocus
          aria-label="Search commands"
          placeholder="What needs your attention?"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
        />
        <button
          className="icon-button"
          aria-label="Close command palette"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <div className="palette-results" role="listbox" aria-label="Commands">
        {filtered.map((c, i) => (
          <button
            key={c.label}
            role="option"
            aria-selected={active === i}
            onMouseMove={() => setActive(i)}
            onClick={() => {
              c.run();
              close();
            }}
          >
            {active === i && (
              <motion.span
                className="palette-highlight"
                layoutId="palette-highlight"
                transition={soft}
              />
            )}
            <span>
              <Command size={16} />
              <span>
                <strong>{c.label}</strong>
                <small>{c.detail}</small>
              </span>
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
        {filtered.length === 0 && (
          <p>No matching commands. Try “plan”, “faculty” or “theme”.</p>
        )}
      </div>
      <footer>
        <span>↑ ↓ to navigate · Enter to select</span>
        <kbd>Esc</kbd> to close
      </footer>
    </dialog>
  );
}
export type ToastItem = { id: number; message: string; undo?: () => void };
export function Toast({
  items,
  dismiss,
}: {
  items: ToastItem[];
  dismiss: (id: number) => void;
}) {
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            layout
            className="toast"
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, filter: "blur(3px)" }}
            transition={soft}
          >
            <Check size={17} />
            <span>{t.message}</span>
            {t.undo && (
              <button
                onClick={() => {
                  t.undo?.();
                  dismiss(t.id);
                }}
              >
                Undo
              </button>
            )}
            <button
              aria-label="Dismiss notification"
              onClick={() => dismiss(t.id)}
            >
              <X size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
export function MotionLab({
  replay,
  slow,
  setSlow,
  reduced,
  setReduced,
  newAlert,
  showClash,
}: {
  replay: () => void;
  slow: boolean;
  setSlow: (v: boolean) => void;
  reduced: boolean;
  setReduced: (v: boolean) => void;
  newAlert: () => void;
  showClash: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="motion-lab">
      <AnimatePresence>
        {open && (
          <motion.div
            className="lab-panel"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={soft}
          >
            <h3>Motion lab</h3>
            <button onClick={replay}>
              <RotateCcw size={14} />
              Replay the opening
            </button>
            <label>
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => setSlow(e.target.checked)}
              />
              Slow motion · 2.5×
            </label>
            <label>
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => setReduced(e.target.checked)}
              />
              Reduced motion
            </label>
            <button onClick={newAlert}>
              <Bell size={14} />
              Trigger a new alert
            </button>
            <button onClick={showClash}>
              <CalendarDays size={14} />
              Show a timetable clash
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        className="lab-trigger"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <SlidersHorizontal size={14} />
        Motion lab
      </button>
    </div>
  );
}
