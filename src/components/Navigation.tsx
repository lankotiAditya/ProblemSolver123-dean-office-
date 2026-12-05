import { useState } from "react";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  UsersRound,
  CalendarDays,
  Workflow,
  BookOpen,
  GraduationCap,
  Landmark,
  ClipboardCheck,
  ChartNoAxesCombined,
  Settings2,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  PanelLeftClose,
} from "lucide-react";
import { Avatar } from "./Primitives";
import { soft } from "../styles/motion";
const nav = [
  LayoutDashboard,
  UsersRound,
  CalendarDays,
  Workflow,
  BookOpen,
  GraduationCap,
  Landmark,
  ClipboardCheck,
  ChartNoAxesCombined,
  Settings2,
];
const labels = [
  "Dashboard",
  "Faculty workload",
  "Teaching timetable",
  "Research pipeline",
  "Publications",
  "PhD scholars",
  "Grants and funding",
  "Approvals",
  "Reports",
  "Settings",
];
export function Rail({ navigate }: { navigate: (name: string) => void }) {
  const [active, setActive] = useState(0);
  return (
    <aside className="rail" aria-label="Main navigation">
      <div className="rail-top">
        <span className="rail-mark">
          <BookOpen size={22} />
        </span>
        <strong className="rail-label">Dean’s office</strong>
      </div>
      <nav>
        {nav.map((Icon, i) => (
          <button
            key={labels[i]}
            aria-label={labels[i]}
            aria-current={active === i ? "page" : undefined}
            onClick={() => {
              setActive(i);
              navigate(labels[i]);
            }}
          >
            {active === i && (
              <motion.span
                className="rail-active"
                layoutId="rail-active"
                transition={soft}
              />
            )}
            <Icon size={19} />
            <span className="rail-label">{labels[i]}</span>
          </button>
        ))}
      </nav>
      <div className="rail-bottom">
        <PanelLeftClose size={18} />
        <span className="rail-label">Keep every file moving.</span>
      </div>
    </aside>
  );
}
export function TopBar({
  dark,
  toggleTheme,
  openPalette,
  term,
  setTerm,
  notifications,
  institution,
  profile,
  terms,
}: {
  institution: { name: string; office: string; logo_path: string };
  profile: { name: string; role: string; initials: string };
  terms: { id: number; label: string }[];
  dark: boolean;
  toggleTheme: (x: number, y: number) => void;
  openPalette: () => void;
  term: string;
  setTerm: (t: string) => void;
  notifications: () => void;
}) {
  const [logo, setLogo] = useState(true);
  return (
    <header className="topbar">
      <div className="identity">
        {logo ? (
          <img
            src={institution.logo_path}
            alt="Official IIM Lucknow logo"
            onError={() => setLogo(false)}
          />
        ) : (
          <div className="logo-placeholder">
            Official logo
            <br />
            not supplied
          </div>
        )}
        <div>
          <strong>{institution.name}</strong>
          <span>{institution.office}</span>
        </div>
      </div>
      <div className="top-tools">
        <button
          className="search-trigger"
          onClick={openPalette}
          aria-label="Open command palette"
        >
          <Search size={17} />
          <span>Find anything</span>
          <kbd>⌘ K</kbd>
        </button>
        <label className="term">
          <select
            aria-label="Academic term"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          >
            {terms.map((t) => (
              <option key={t.id}>{t.label}</option>
            ))}
          </select>
          <ChevronDown size={13} />
        </label>
        <button
          className="icon-button notification"
          aria-label="View notifications"
          onClick={notifications}
        >
          <Bell size={18} />
          <span />
        </button>
        <button
          className="icon-button"
          aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            toggleTheme(r.x + r.width / 2, r.y + r.height / 2);
          }}
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="user">
          <Avatar initials={profile.initials} />
          <div>
            <strong>{profile.name}</strong>
            <span>{profile.role}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
