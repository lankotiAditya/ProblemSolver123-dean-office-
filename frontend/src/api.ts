import type { Faculty, Project } from "./data";
import type { Alert } from "./components/Margin";
export type Move = {
  id: number;
  from: number;
  to: number;
  hours: number;
  course: string;
  label: string;
};
export type Session = {
  id: number;
  day: number;
  slot: number;
  movable: number;
  room: string;
  person: string;
  title: string;
  facultyId: number;
  clash: boolean;
};
export type Deadline = {
  id: number;
  title: string;
  detail: string;
  due_on: string;
};
export type Term = {
  id: number;
  label: string;
  starts_on: string;
  ends_on: string;
  reference_date: string;
};
export type Dashboard = {
  office: OfficeData;
  version: number;
  institution: { name: string; office: string; logo_path: string };
  profile: { name: string; role: string; initials: string };
  theme: "light" | "dark";
  term: Term;
  terms: Term[];
  people: Faculty[];
  projects: Project[];
  sessions: Session[];
  alerts: Alert[];
  deadlines: Deadline[];
  leaveRequests: { id: number; facultyId: number; hours: number }[];
  plan: {
    id: number;
    status: "Proposed" | "Applied";
    applied_operation_id: number | null;
    moves: Move[];
    balanced: number;
    projectedBalanced: number;
    canApply: boolean;
    issue: string | null;
  };
  stats: {
    utilisation: number;
    activeProjects: number;
    publications: number;
    publicationDelta: number;
    approvals: number;
    approvalsThisWeek: number;
  };
  undo: { id: number; message: string } | null;
  operationId?: number;
};
export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const browserDemo = import.meta.env.VITE_BROWSER_DEMO === "true";
export async function apiResponse(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  if (browserDemo)
    return (await import("./demo/browser-api.mjs")).browserResponse(path, init);
  return fetch(path, init);
}
export async function downloadApiFile(path: string, filename: string) {
  const response = await apiResponse(path);
  if (!response.ok) throw new Error("The file could not be downloaded.");
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
export async function api<T>(path: string, data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await apiResponse(path, {
      method: data === undefined ? "GET" : "POST",
      headers: data === undefined ? {} : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new RequestError(
      0,
      "The local backend is unavailable. Start npm run dev and try again.",
    );
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new RequestError(
      response.status,
      "The server did not return data. Restart npm run dev to load the backend.",
    );
  }
  if (!response.ok)
    throw new RequestError(
      response.status,
      result.error ?? "The request failed. Please try again.",
    );
  return result as T;
}
export type Entity = "faculty" | "courses" | "projects";
export type Assignment = {
  id?: number;
  facultyId: number;
  hours: number;
  section: string;
};
export type FacultyRecord = {
  id: number;
  name: string;
  initials: string;
  departmentId: number;
  department: string;
  teaching: number;
  research: number;
  links: {
    assignments: number;
    sessions: number;
    projects: number;
    memberships: number;
    publications: number;
    scholars: number;
    leaveRequests: number;
    planMoves: number;
  };
};
export type CourseRecord = {
  id: number;
  title: string;
  departmentId: number;
  department: string;
  programme: string;
  assignments: Assignment[];
  links: { assignments: number; sessions: number; planMoves: number };
};
export type ProjectRecord = {
  id: number;
  title: string;
  stage: number;
  tag: string;
  dueOn: string;
  featured: number;
  facultyId: number;
  owner: string;
  links: {
    members: number;
    publications: number;
    grants: number;
    approvals: number;
    deadlines: number;
    scholars: number;
  };
};
export type Records = {
  version: number;
  departments: { id: number; name: string }[];
  faculty: FacultyRecord[];
  courses: CourseRecord[];
  projects: ProjectRecord[];
};
export type OfficeDocument = {
  id: number;
  category: string;
  filename: string;
  version: number;
  current: number;
  checked: number;
  size: number;
  mime: string;
  uploaded_at: string;
  replaces_id: number | null;
};
export type SeedAccount = {
  id: number;
  faculty_id: number | null;
  owner_name: string;
  funding_year: string;
  allotted: number;
  spent: number;
  committed: number;
  available: number;
};
export type OfficeRequest = {
  id: number;
  code: string;
  term_id: number;
  unit_id: number;
  unit: string;
  type: string;
  requester_name: string;
  faculty_id: number | null;
  seed_account_id: number | null;
  amount: number;
  subject: string;
  description: string;
  source: string;
  source_reference: string;
  due_on: string;
  created_at: string;
  status: string;
  director_required: number;
  director_approved: number;
  paper_signature_required: number;
  required: string[];
  documents: OfficeDocument[];
  missing: string[];
  unchecked: string[];
  blockers: string[];
  account: SeedAccount | null;
  nextAction: string;
  events: {
    id: number;
    action: string;
    note: string;
    from_status: string;
    to_status: string;
    created_at: string;
  }[];
};
export type OfficeData = {
  requests: OfficeRequest[];
  accounts: SeedAccount[];
  units: { id: number; name: string }[];
  categories: string[];
  requestTypes: string[];
};
