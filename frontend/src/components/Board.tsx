import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  TriangleAlert,
  CircleCheck,
  Diamond,
  ChevronRight,
  SlidersHorizontal,
  Info,
} from "lucide-react";
import type { Faculty, Status } from "../data";
import { status, statusClass } from "../data";
import { Avatar, Ticker } from "./Primitives";
import { soft, timing, seconds } from "../styles/motion";
export function StatusBadge({ hours }: { hours: number }) {
  const c = statusClass(hours);
  return (
    <span className={`status ${c}`}>
      {c === "over" ? (
        <TriangleAlert size={12} />
      ) : c === "under" ? (
        <Diamond size={11} />
      ) : (
        <CircleCheck size={12} />
      )}{" "}
      {status(hours)}
    </span>
  );
}
export function Track({ person, ghost }: { person: Faculty; ghost?: number }) {
  return (
    <div
      className="track"
      role="img"
      aria-label={`${person.teaching} teaching hours, ${person.research} research hours. Healthy teaching range 108 to 132 hours; norm 120 hours.`}
      title={`Teaching: ${person.teaching}h · Research: ${person.research}h · Healthy: 108–132h`}
    >
      <span className="healthy-band" />
      <span className="norm-marker" />
      <motion.span
        className="teaching-bar"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: Math.min(1, person.teaching / 180) }}
        transition={soft}
      />
      <motion.span
        className="research-bar"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: Math.min(1, person.research / 180) }}
        transition={soft}
      />
      <AnimatePresence>
        {ghost !== undefined && (
          <motion.span
            className="ghost-marker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            style={{ left: `${(ghost / 180) * 100}%` }}
          >
            <span>{ghost}h</span>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
export function FacultyRow({
  person,
  index,
  ghost,
  onClick,
  highlight,
}: {
  person: Faculty;
  index: number;
  ghost?: number;
  onClick: () => void;
  highlight: boolean;
}) {
  return (
    <motion.div
      layout="position"
      className={`faculty-row ${highlight ? "highlight" : ""}`}
      id={`faculty-${person.id}`}
      style={{ viewTransitionName: `faculty-row-${person.id}` }}
      initial={{ opacity: 0, y: 12, filter: "blur(3px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, filter: "blur(4px)" }}
      transition={{
        ...soft,
        delay: seconds(Math.min(index, 11) * timing.stagger),
      }}
    >
      <button
        className="faculty-person"
        onClick={onClick}
        aria-label={`View ${person.name}`}
      >
        <span style={{ viewTransitionName: `avatar-${person.id}` }}>
          <Avatar initials={person.initials} />
        </span>
        <span>
          <strong style={{ viewTransitionName: `name-${person.id}` }}>
            {person.name}
          </strong>
          <small>{person.area}</small>
        </span>
      </button>
      <Track person={person} ghost={ghost} />
      <span className="hours teaching">
        <Ticker value={person.teaching} />
        <small> h</small>
      </span>
      <span className="hours research">
        <Ticker value={person.research} />
        <small> h</small>
      </span>
      <StatusBadge hours={person.teaching} />
      <button
        className="row-open"
        onClick={onClick}
        aria-label={`Open details for ${person.name}`}
      >
        <ChevronRight size={15} />
      </button>
    </motion.div>
  );
}
export function Board({
  people,
  filter,
  setFilter,
  sort,
  setSort,
  preview,
  open,
  highlight,
  manage,
}: {
  manage: () => void;
  people: Faculty[];
  filter: Status | "All";
  setFilter: (s: Status | "All") => void;
  sort: "asc" | "desc";
  setSort: (s: "asc" | "desc") => void;
  preview: Record<number, number>;
  open: (f: Faculty) => void;
  highlight: number | null;
}) {
  const [sortBy, setSortBy] = useState<
    "teaching" | "research" | "name" | "status"
  >("teaching");
  const changeSort = (field: typeof sortBy) => {
    setSortBy(field);
    setSort(sortBy === field && sort === "desc" ? "asc" : "desc");
  };
  const shown = people
    .filter((p) => filter === "All" || status(p.teaching) === filter)
    .sort((a, b) => {
      const comparison =
        sortBy === "name"
          ? a.name.localeCompare(b.name)
          : sortBy === "status"
            ? status(a.teaching).localeCompare(status(b.teaching))
            : a[sortBy] - b[sortBy];
      return sort === "asc" ? comparison : -comparison;
    });
  return (
    <section className="board" id="workload" aria-label="Faculty workload">
      <div className="section-heading">
        <div>
          <h2>
            Faculty workload <span>{people.length}</span>
          </h2>
          <p>A clearer view of capacity this term.</p>
        </div>
        <button className="manage-inline" onClick={manage}>
          Manage faculty
        </button>
        <span className="board-unit">
          Hours / term <Info size={13} />
        </span>
      </div>
      <div className="board-tools">
        <div className="segmented" role="group" aria-label="Filter faculty">
          {(["All", "Over norm", "Balanced", "Under norm"] as const).map(
            (f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {filter === f && (
                  <motion.span
                    layoutId="filter-thumb"
                    className="segment-thumb"
                    transition={soft}
                  />
                )}
                <span>
                  {f}{" "}
                  <b>
                    {f === "All"
                      ? people.length
                      : people.filter((p) => status(p.teaching) === f).length}
                  </b>
                </span>
              </button>
            ),
          )}
        </div>
        <span className="range-key">
          <span /> Healthy range <b>108–132 h</b>
        </span>
      </div>
      <div className="board-column-head">
        <button
          className="sort-name"
          onClick={() => changeSort("name")}
          aria-label="Sort faculty names"
        >
          Faculty member
        </button>
        <span className="axis">
          <i>0</i>
          <i>60</i>
          <i className="norm-label">120 · norm</i>
          <i>180 h</i>
        </span>
        <button
          onClick={() => changeSort("teaching")}
          aria-label="Sort teaching hours"
        >
          Teaching{" "}
          {sort === "desc" ? <ArrowDown size={12} /> : <ArrowUp size={12} />}
        </button>
        <button
          className="sort-research"
          onClick={() => changeSort("research")}
          aria-label="Sort research hours"
        >
          Research
        </button>
        <button
          className="sort-status"
          onClick={() => changeSort("status")}
          aria-label="Sort workload status"
        >
          Status
        </button>
        <SlidersHorizontal size={13} />
      </div>
      <div className="rows">
        {shown.length === 0 && (
          <p className="records-empty">
            {people.length
              ? "No faculty match this filter. Choose All to see the full board."
              : "No faculty yet. Choose Manage faculty to add your first profile."}
          </p>
        )}
        <AnimatePresence mode="popLayout">
          {shown.map((p, i) => (
            <FacultyRow
              key={p.id}
              person={p}
              index={i}
              ghost={preview[p.id]}
              onClick={() => open(p)}
              highlight={highlight === p.id}
            />
          ))}
        </AnimatePresence>
      </div>
      <footer className="board-footer">
        <span>
          <i className="teaching-dot" /> Teaching <i className="research-dot" />{" "}
          Research
        </span>
        <span>
          Norm: 120 teaching hours · Click a faculty member to explore
        </span>
      </footer>
    </section>
  );
}
