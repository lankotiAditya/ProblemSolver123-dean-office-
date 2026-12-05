import { motion } from "framer-motion";
import {
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Plus,
  FileDown,
  Coffee,
  Undo2,
  UsersRound,
} from "lucide-react";
import { Button, Ticker, Sparkline } from "./Primitives";
import { bounce, timing, seconds } from "../styles/motion";
export function Headline({
  over,
  manage,
  balanced,
  total,
  applied,
  action,
  apply,
  undo,
}: {
  over: number;
  manage: () => void;
  balanced: number;
  total: number;
  applied: boolean;
  action: (s: string) => void;
  apply: () => void;
  undo: () => void;
}) {
  const title =
    total === 0
      ? "Add your first faculty member to begin."
      : over === 0
        ? balanced === total
          ? total === 10
            ? "All ten faculty are within their teaching range."
            : `All ${total} faculty are within their teaching range.`
          : total - balanced === 1
            ? "One faculty member is below their teaching range."
            : `${total - balanced} faculty are below their teaching range.`
        : over === 1
          ? "One faculty member is over their teaching norm."
          : `${over === 3 ? "Three" : over} faculty are over their teaching norm.`;
  return (
    <section className="hero">
      <div className="hero-meta">
        <span>
          <i /> Research operations
        </span>
        <span className="demo-label">Fictional demo data</span>
      </div>
      <h1 aria-live="polite" key={title}>
        {title.split(" ").map((word, i) => (
          <motion.span
            key={i}
            initial={{ y: 14, opacity: 0, filter: "blur(6px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            transition={{
              ...bounce,
              delay: seconds(Math.min(i, 12) * timing.stagger),
            }}
          >
            {word}{" "}
          </motion.span>
        ))}
      </h1>
      <p>
        {total === 0
          ? "Create a faculty profile, then add courses and research projects."
          : balanced === total
            ? "Every faculty member is within range. More protected time for the next big idea."
            : "Review the proposed course moves, or manage faculty and assignments to protect research time."}
      </p>
      <div className="quick-actions">
        <Button primary onClick={total === 0 ? manage : applied ? undo : apply}>
          {applied ? <Undo2 size={16} /> : <Sparkles size={16} />}{" "}
          {total === 0 ? "Add faculty" : applied ? "Undo plan" : "Apply plan"}
        </Button>
        <span className="action-rule" />
        <Button onClick={() => action("Assign course")}>
          <Plus size={16} />
          Assign course
        </Button>
        <Button onClick={() => action("Approve research leave")}>
          <Coffee size={16} />
          Approve research leave
        </Button>
        <Button onClick={() => action("Add project")}>
          <Plus size={16} />
          Add project
        </Button>
        <Button onClick={() => action("Export report")}>
          <FileDown size={16} />
          Export report
        </Button>
        <Button onClick={manage}>
          <UsersRound size={16} />
          Manage records
        </Button>
      </div>
    </section>
  );
}
export function StatStrip({
  utilisation,
  approval,
  activeProjects,
  publications,
  publicationDelta,
  approvalsThisWeek,
  shownProjects,
}: {
  utilisation: number;
  approval: number;
  activeProjects: number;
  publications: number;
  publicationDelta: number;
  approvalsThisWeek: number;
  shownProjects: number;
}) {
  return (
    <section className="stats" aria-label="Key figures">
      {[
        {
          label: "Teaching-load utilisation",
          value: utilisation,
          suffix: "%",
          delta: `${utilisation - 100}% against teaching norm`,
          down: true,
        },
        {
          label: "Active research projects",
          value: activeProjects,
          suffix: "",
          delta: `${shownProjects} shown in pipeline`,
        },
        {
          label: "Publications this year",
          value: publications,
          suffix: "",
          delta: `${publicationDelta >= 0 ? "+" : ""}${publicationDelta} against last year`,
        },
        {
          label: "Approvals waiting",
          value: approval,
          suffix: "",
          delta: `${approvalsThisWeek} need you this week`,
          down: true,
        },
      ].map((s, i) => (
        <div className="stat" key={s.label}>
          <span className="stat-label">{s.label}</span>
          <div className="stat-value">
            <Ticker value={s.value} />
            <span>{s.suffix}</span>
            <Sparkline variant={i} />
          </div>
          <small className={s.down ? "muted-delta" : "positive-delta"}>
            {s.down ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{" "}
            {s.delta}
          </small>
        </div>
      ))}
    </section>
  );
}
