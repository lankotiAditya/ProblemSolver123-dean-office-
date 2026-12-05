import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarDays,
  Workflow,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ArrowUpRight,
  TriangleAlert,
  Check,
  Plus,
  Pencil,
} from "lucide-react";
import type { Project } from "../data";
import type { Session as TeachingSession } from "../api";
import { Button } from "./Primitives";
import { soft, timing, seconds } from "../styles/motion";
export function Timetable({
  clash,
  resolve,
  sessions,
  referenceDate,
}: {
  clash: boolean;
  resolve: () => void;
  sessions: TeachingSession[];
  referenceDate: string;
}) {
  const first = new Date(referenceDate + "T12:00:00Z");
  first.setUTCDate(first.getUTCDate() + ((8 - first.getUTCDay()) % 7));
  const days = Array.from({ length: 5 }, (_, i) => {
    const date = new Date(first);
    date.setUTCDate(date.getUTCDate() + i);
    return date;
  });
  const slots = ["09:00–10:30", "11:00–12:30", "14:00–15:30"];
  return (
    <section className="timetable">
      <div className="lower-caption">
        <p>
          <span className={`inline-status ${clash ? "over" : "balanced"}`}>
            {clash ? <TriangleAlert size={13} /> : <Check size={13} />}{" "}
            {clash ? "1 timetable clash" : "No timetable clashes"}
          </span>
          <span className="caption-rest">
            {" "}
            · Week of{" "}
            {first.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </span>
        </p>
        {clash ? (
          <Button className="small outlined" onClick={resolve}>
            Resolve clash
          </Button>
        ) : (
          <span className="week-navigation">This week</span>
        )}
      </div>
      <div className="calendar">
        <div className="calendar-head">
          <span>IST</span>
          {days.map((d) => (
            <span key={d.toISOString()}>
              {d.toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                timeZone: "UTC",
              })}
            </span>
          ))}
        </div>
        <div className="calendar-body">
          <div className="times">
            <span>09:00</span>
            <span>11:00</span>
            <span>14:00</span>
          </div>
          {days.map((day, d) => (
            <div className="calendar-day" key={day.toISOString()}>
              {[0, 1, 2].map((t) => (
                <div className="calendar-cell" key={t} />
              ))}
              {sessions
                .filter((s) => s.day === d)
                .map((session) => (
                  <motion.div
                    key={session.id}
                    layoutId={`session-${session.id}`}
                    className={`session ${session.movable ? "movable" : ""} ${session.movable && session.clash ? "clash" : ""}`}
                    initial={false}
                    animate={{
                      y:
                        session.slot * 76 +
                        (session.movable && session.clash ? 29 : 6),
                    }}
                    transition={soft}
                  >
                    <strong>{session.title}</strong>
                    <small>
                      {session.person.replace("Dr. ", "")}
                      {session.clash ? " · Room clash" : ""}
                    </small>
                    <span>
                      {slots[session.slot]} · {session.room}
                    </span>
                  </motion.div>
                ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
const stages = [
  "Proposal",
  "Funded",
  "In progress",
  "Under review",
  "Published",
];
export function Pipeline({
  projects,
  onMove,
  add,
  manage,
  editProject,
}: {
  projects: Project[];
  onMove: (id: number, stage: number) => void;
  add: () => void;
  manage: () => void;
  editProject: (id: number) => void;
}) {
  const columns = useRef<(HTMLDivElement | null)[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  return (
    <section className="pipeline">
      <div className="lower-caption">
        <p>
          {projects.length} selected projects.{" "}
          <span className="caption-rest">
            Drag a project to update its stage.
          </span>
        </p>
        <Button className="small" onClick={manage}>
          Manage projects
        </Button>
        <Button className="small" onClick={add}>
          <Plus size={14} />
          Add project
        </Button>
      </div>
      <div className="pipeline-columns">
        {stages.map((s, i) => (
          <div
            className={`pipeline-column ${hover === i ? "drop-hover" : ""}`}
            ref={(el) => {
              columns.current[i] = el;
            }}
            key={s}
          >
            <h3>
              <span className={`stage-dot stage-${i}`} />
              {s}
              <b>{projects.filter((p) => p.stage === i).length}</b>
            </h3>
            {projects
              .filter((p) => p.stage === i)
              .map((p) => (
                <motion.article
                  layout
                  layoutId={`project-${p.id}`}
                  drag
                  dragSnapToOrigin
                  dragMomentum={false}
                  onDragStart={() => setDragging(p.id)}
                  onDrag={(_, info) => {
                    setHover(
                      columns.current.findIndex((c) => {
                        const r = c?.getBoundingClientRect();
                        return (
                          r &&
                          info.point.x - window.scrollX >= r.left &&
                          info.point.x - window.scrollX <= r.right &&
                          info.point.y - window.scrollY >= r.top &&
                          info.point.y - window.scrollY <= r.bottom
                        );
                      }),
                    );
                  }}
                  onDragEnd={(_, info) => {
                    const target = columns.current.findIndex((c) => {
                      const r = c?.getBoundingClientRect();
                      return (
                        r &&
                        info.point.x - window.scrollX >= r.left &&
                        info.point.x - window.scrollX <= r.right &&
                        info.point.y - window.scrollY >= r.top &&
                        info.point.y - window.scrollY <= r.bottom
                      );
                    });
                    if (target >= 0 && target !== p.stage) onMove(p.id, target);
                    setHover(null);
                    setDragging(null);
                  }}
                  whileDrag={{
                    scale: 1.04,
                    rotate: 2,
                    zIndex: 30,
                    boxShadow: "var(--shadow)",
                  }}
                  transition={soft}
                  className={`project ${dragging === p.id ? "dragging" : ""}`}
                  key={p.id}
                  tabIndex={0}
                  aria-label={`${p.title}, ${s}. Use left and right arrow keys to change stage.`}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                      e.preventDefault();
                      onMove(
                        p.id,
                        Math.max(
                          0,
                          Math.min(
                            4,
                            p.stage + (e.key === "ArrowRight" ? 1 : -1),
                          ),
                        ),
                      );
                    }
                  }}
                >
                  <span className="project-tag">
                    {p.tag}
                    <GripVertical size={13} />
                  </span>
                  <strong>{p.title}</strong>
                  <small>{p.owner}</small>
                  <footer>
                    <span>{p.date}</span>
                    <button
                      className="pipeline-card-edit"
                      aria-label={`Edit project ${p.title}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        editProject(p.id);
                      }}
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                  </footer>
                </motion.article>
              ))}
            {!projects.some((p) => p.stage === i) && (
              <div className="empty-stage">Drop a project here</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function LowerArea({
  tab,
  setTab,
  clash,
  resolve,
  sessions,
  referenceDate,
  projects,
  onMove,
  add,
  manage,
  editProject,
}: {
  tab: number;
  setTab: (n: number) => void;
  clash: boolean;
  resolve: () => void;
  sessions: TeachingSession[];
  referenceDate: string;
  projects: Project[];
  onMove: (id: number, stage: number) => void;
  add: () => void;
  manage: () => void;
  editProject: (id: number) => void;
}) {
  const previous = useRef(tab);
  const direction = tab >= previous.current ? 1 : -1;
  return (
    <section className="lower-area" id="lower-area">
      <div
        className="lower-tabs"
        role="tablist"
        aria-label="Teaching and research"
      >
        <button
          role="tab"
          id="tab-timetable"
          aria-controls="panel-timetable"
          tabIndex={tab === 0 ? 0 : -1}
          aria-selected={tab === 0}
          onClick={() => {
            previous.current = tab;
            setTab(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              setTab(1);
              document.getElementById("tab-pipeline")?.focus();
            }
          }}
        >
          <CalendarDays size={17} />
          Teaching timetable
          {tab === 0 && <motion.span layoutId="lower-tab" transition={soft} />}
        </button>
        <button
          role="tab"
          id="tab-pipeline"
          aria-controls="panel-pipeline"
          tabIndex={tab === 1 ? 0 : -1}
          aria-selected={tab === 1}
          onClick={() => {
            previous.current = tab;
            setTab(1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              setTab(0);
              document.getElementById("tab-timetable")?.focus();
            }
          }}
        >
          <Workflow size={17} />
          Research pipeline <b>{projects.length}</b>
          {tab === 1 && <motion.span layoutId="lower-tab" transition={soft} />}
        </button>
        <span className="lower-note">A connected view of the week ahead</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          role="tabpanel"
          aria-labelledby={tab === 0 ? "tab-timetable" : "tab-pipeline"}
          id={tab === 0 ? "panel-timetable" : "panel-pipeline"}
          key={tab}
          initial={{ opacity: 0, x: direction * 12, filter: "blur(3px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: direction * -12, filter: "blur(3px)" }}
          transition={{ duration: seconds(timing.ui) }}
        >
          {tab === 0 ? (
            <Timetable
              clash={clash}
              resolve={resolve}
              sessions={sessions}
              referenceDate={referenceDate}
            />
          ) : (
            <Pipeline
              projects={projects}
              onMove={onMove}
              add={add}
              manage={manage}
              editProject={editProject}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
