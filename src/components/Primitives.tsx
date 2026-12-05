import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { soft, timing, seconds } from "../styles/motion";
export function Ticker({
  value,
  formatted,
}: {
  value: number;
  formatted?: string;
}) {
  return (
    <span className="ticker">
      <span className="sr-only">{formatted ?? value}</span>
      {(formatted ?? String(value)).split("").map((n, i) =>
        Number.isNaN(Number(n)) ? (
          <span key={i} aria-hidden="true">
            {n}
          </span>
        ) : (
          <span className="digit" aria-hidden="true" key={i}>
            <motion.span
              initial={{ y: 0 }}
              animate={{ y: `-${Number(n) * 10}%` }}
              transition={soft}
            >
              {Array.from({ length: 10 }, (_, j) => (
                <i key={j}>{j}</i>
              ))}
            </motion.span>
          </span>
        ),
      )}
    </span>
  );
}
export function Button({
  children,
  onClick,
  primary = false,
  className = "",
  type = "button",
  ...props
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  className?: string;
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
  "aria-label"?: string;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      transition={{ duration: seconds(timing.quick) }}
      type={type}
      className={`button ${primary ? "primary" : ""} ${className}`}
      onClick={onClick}
      {...props}
    >
      {children}
    </motion.button>
  );
}
export function Avatar({
  initials,
  large = false,
}: {
  initials: string;
  large?: boolean;
}) {
  return <span className={`avatar ${large ? "large" : ""}`}>{initials}</span>;
}
export function Sparkline({ variant = 0 }: { variant?: number }) {
  const paths = [
    "M1 30 C12 30 13 19 24 23 S40 24 48 13 S63 20 73 9 S91 13 104 2",
    "M1 30 C12 32 14 23 26 24 S43 14 53 19 S68 6 79 10 S92 8 104 2",
    "M1 29 C12 29 13 20 25 22 S40 15 50 17 S66 10 75 12 S92 1 104 5",
  ];
  return (
    <svg className="sparkline" viewBox="0 0 106 36" aria-hidden="true">
      <path
        d={paths[variant % 3]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        opacity=".15"
      />
      <motion.path
        d={paths[variant % 3]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{
          duration: seconds(timing.scene),
          delay: seconds(timing.settle),
        }}
      />
    </svg>
  );
}
