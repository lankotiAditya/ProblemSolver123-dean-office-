import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Check,
  ArrowRight,
  TriangleAlert,
  Clock3,
  ChevronRight,
  Undo2,
} from "lucide-react";
import type { Move, Deadline } from "../api";
import { Button } from "./Primitives";
import { soft, timing, seconds } from "../styles/motion";
export function PlanPanel({
  applied,
  moves,
  balanced,
  total,
  projectedBalanced,
  canApply,
  issue,
  preview,
  apply,
  undo,
}: {
  applied: boolean;
  moves: Move[];
  balanced: number;
  total: number;
  projectedBalanced: number;
  canApply: boolean;
  issue: string | null;
  preview: (i: number | null) => void;
  apply: () => void;
  undo: () => void;
}) {
  return (
    <motion.section
      className={`plan-panel ${applied ? "plan-done" : ""}`}
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ ...soft, delay: seconds(timing.scene) }}
    >
      <div className="plan-title">
        <Sparkles size={17} />
        <h2>{applied ? "A better balance" : "A little redistribution."}</h2>
        <span>01</span>
      </div>
      <p>
        {applied
          ? `${balanced} faculty are in the healthy range. Changes are saved to the database.`
          : `${moves.length} course moves. ${projectedBalanced} faculty in range after the plan.`}
      </p>
      <div className="plan-moves">
        {moves.map((m, i) => (
          <button
            key={m.id}
            onMouseEnter={() => !applied && preview(i)}
            onMouseLeave={() => preview(null)}
            onFocus={() => !applied && preview(i)}
            onBlur={() => preview(null)}
            aria-label={`Preview moving ${m.course}, ${m.hours} hours, ${m.label}`}
          >
            <span className="move-icon">
              {applied ? <Check size={13} /> : <ArrowRight size={13} />}
            </span>
            <span>
              <strong>{m.course}</strong>
              <small>{m.label}</small>
            </span>
            <b>
              {m.hours}
              <small> h</small>
            </b>
          </button>
        ))}
      </div>
      <div className="plan-impact">
        <span>
          <b>
            {applied
              ? `${balanced} / ${total}`
              : `${balanced} → ${projectedBalanced}`}
          </b>
          <small>faculty in balance</small>
        </span>
        <span>
          <b>+{moves.reduce((n, m) => n + m.hours, 0)} h</b>
          <small>research capacity restored</small>
        </span>
      </div>
      <Button
        disabled={!applied && !canApply}
        title={issue ?? undefined}
        onClick={applied ? undo : apply}
        className="plan-apply"
      >
        {applied ? <Undo2 size={15} /> : <Sparkles size={15} />}{" "}
        {applied ? "Undo plan" : "Apply plan"}
        <span>{applied ? "Restore loads" : "Previewed. Ready."}</span>
      </Button>
      {!applied && (
        <small className="plan-hint">
          {issue ?? "Hover a move to preview it on the board."}
        </small>
      )}
    </motion.section>
  );
}
export type Alert = {
  id: string;
  title: string;
  detail: string;
  faculty: number;
  severity: "high" | "medium";
};
export function AlertList({
  alerts,
  select,
}: {
  alerts: Alert[];
  select: (a: Alert) => void;
}) {
  return (
    <section className="attention" id="attention">
      <div className="margin-heading">
        <h2>Needs attention</h2>
        <span>{alerts.length}</span>
      </div>
      <AnimatePresence initial={false}>
        {alerts.map((a) => (
          <motion.button
            layout
            key={a.id}
            className="alert"
            onClick={() => select(a)}
            exit={{ opacity: 0, x: 20, filter: "blur(4px)" }}
            transition={soft}
          >
            <span className={`alert-symbol ${a.severity}`}>
              {a.severity === "high" ? (
                <TriangleAlert size={15} />
              ) : (
                <Clock3 size={15} />
              )}
            </span>
            <span>
              <strong>{a.title}</strong>
              <small>{a.detail}</small>
            </span>
            <ChevronRight size={14} />
          </motion.button>
        ))}
      </AnimatePresence>
      {alerts.length === 0 && (
        <p className="all-clear">
          <Check size={16} /> All clear. A good place to be.
        </p>
      )}
    </section>
  );
}
export function Timeline({
  open,
  deadlines,
  referenceDate,
}: {
  open: (title: string) => void;
  deadlines: Deadline[];
  referenceDate: string;
}) {
  const first = new Date(referenceDate + "T12:00:00Z");
  const dates = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(first);
    d.setUTCDate(d.getUTCDate() + i);
    return d;
  });
  return (
    <section className="timeline">
      <div className="margin-heading">
        <h2>Next two weeks</h2>
        <small>
          {dates[0].getUTCDate()}–{dates[13].getUTCDate()}{" "}
          {first.toLocaleDateString("en-GB", {
            month: "short",
            timeZone: "UTC",
          })}
        </small>
      </div>
      <div className="days" aria-label="14 day deadline timeline">
        {dates.map((date, i) => (
          <span
            className={`${deadlines.some((d) => d.due_on === date.toISOString().slice(0, 10)) ? "deadline-day" : ""} ${i === 0 ? "today" : ""}`}
            key={i}
          >
            {date.getUTCDate()}
            <i />
          </span>
        ))}
      </div>
      {deadlines.map((d) => (
        <button className="deadline" onClick={() => open(d.title)} key={d.id}>
          <span className="date-block">
            <b>{Number(d.due_on.slice(8, 10))}</b>
            <small>
              {new Date(d.due_on + "T12:00:00Z").toLocaleDateString("en-GB", {
                month: "short",
                timeZone: "UTC",
              })}
            </small>
          </span>
          <span>
            <strong>{d.title}</strong>
            <small>{d.detail}</small>
          </span>
        </button>
      ))}
    </section>
  );
}
