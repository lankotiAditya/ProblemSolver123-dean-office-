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
export const faculty: Faculty[] = [
  {
    id: 1,
    name: "Dr. Aanya Example",
    initials: "AE",
    area: "Decision sciences",
    teaching: 156,
    research: 52,
    projects: 3,
    courses: ["Decision modelling", "Business statistics"],
  },
  {
    id: 2,
    name: "Dr. Rohan Sample",
    initials: "RS",
    area: "Finance & accounting",
    teaching: 150,
    research: 60,
    projects: 2,
    courses: ["Corporate finance", "Financial markets"],
  },
  {
    id: 3,
    name: "Dr. Mira Fiction",
    initials: "MF",
    area: "Marketing",
    teaching: 144,
    research: 64,
    projects: 3,
    courses: ["Consumer behaviour", "Marketing lab"],
  },
  {
    id: 4,
    name: "Dr. Kabir Demo",
    initials: "KD",
    area: "Operations management",
    teaching: 126,
    research: 80,
    projects: 2,
    courses: ["Operations strategy"],
  },
  {
    id: 5,
    name: "Dr. Tara Example",
    initials: "TE",
    area: "Business environment",
    teaching: 120,
    research: 88,
    projects: 2,
    courses: ["Managerial economics"],
  },
  {
    id: 6,
    name: "Dr. Dev Sample",
    initials: "DS",
    area: "Human resource management",
    teaching: 120,
    research: 84,
    projects: 1,
    courses: ["Organisation design"],
  },
  {
    id: 7,
    name: "Dr. Isha Fiction",
    initials: "IF",
    area: "Strategic management",
    teaching: 114,
    research: 96,
    projects: 3,
    courses: ["Competitive strategy"],
  },
  {
    id: 8,
    name: "Dr. Neel Demo",
    initials: "ND",
    area: "Decision sciences",
    teaching: 84,
    research: 110,
    projects: 2,
    courses: ["Analytics studio"],
  },
  {
    id: 9,
    name: "Dr. Leela Sample",
    initials: "LS",
    area: "Finance & accounting",
    teaching: 90,
    research: 104,
    projects: 2,
    courses: ["Investment analysis"],
  },
  {
    id: 10,
    name: "Dr. Arjun Example",
    initials: "AX",
    area: "Marketing",
    teaching: 96,
    research: 100,
    projects: 4,
    courses: ["Brand strategy"],
  },
];
export type Status = "Over norm" | "Balanced" | "Under norm";
export const status = (h: number): Status =>
  h > 132 ? "Over norm" : h < 108 ? "Under norm" : "Balanced";
export const statusClass = (h: number) =>
  h > 132 ? "over" : h < 108 ? "under" : "balanced";
export const moves = [
  {
    from: 1,
    to: 8,
    hours: 36,
    course: "Business statistics",
    label: "Aanya → Neel",
  },
  {
    from: 2,
    to: 9,
    hours: 30,
    course: "Financial markets",
    label: "Rohan → Leela",
  },
  {
    from: 3,
    to: 10,
    hours: 24,
    course: "Marketing lab",
    label: "Mira → Arjun",
  },
];
export type Project = {
  id: number;
  title: string;
  owner: string;
  stage: number;
  tag: string;
  date: string;
};
export const projects: Project[] = [
  {
    id: 1,
    title: "Resilient supply networks",
    owner: "Kabir Demo",
    stage: 0,
    tag: "Operations",
    date: "18 Nov",
  },
  {
    id: 2,
    title: "Trust in digital finance",
    owner: "Rohan Sample",
    stage: 1,
    tag: "Finance",
    date: "20 Nov",
  },
  {
    id: 3,
    title: "The inclusive workplace",
    owner: "Dev Sample",
    stage: 2,
    tag: "People",
    date: "24 Nov",
  },
  {
    id: 4,
    title: "Small firms, big transitions",
    owner: "Isha Fiction",
    stage: 2,
    tag: "Strategy",
    date: "26 Nov",
  },
  {
    id: 5,
    title: "Choice in a circular economy",
    owner: "Mira Fiction",
    stage: 3,
    tag: "Marketing",
    date: "27 Nov",
  },
  {
    id: 6,
    title: "Learning with local data",
    owner: "Aanya Example",
    stage: 4,
    tag: "Analytics",
    date: "12 Nov",
  },
];
