export type Faculty = {
  id: number;
  name: string;
  initials: string;
  area: string;
  teaching: number;
  research: number;
  projects: number;
  courses: string[];
};

export type Status = "Over norm" | "Balanced" | "Under norm";
export const status = (h: number): Status =>
  h > 132 ? "Over norm" : h < 108 ? "Under norm" : "Balanced";
export const statusClass = (h: number) =>
  h > 132 ? "over" : h < 108 ? "under" : "balanced";

export type Project = {
  id: number;
  title: string;
  owner: string;
  stage: number;
  tag: string;
  date: string;
};
