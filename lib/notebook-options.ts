export const NOTEBOOK_COVERS = [
  {
    id: "mountain-dawn",
    label: "Mountain dawn",
    url: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "quiet-library",
    label: "Quiet library",
    url: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "greenhouse",
    label: "Greenhouse",
    url: "https://images.unsplash.com/photo-1497250681960-ef046c08a56e?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "blue-hour",
    label: "Blue hour",
    url: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "wildflowers",
    label: "Wildflowers",
    url: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "coastline",
    label: "Coastline",
    url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "golden-hour",
    label: "Golden hour",
    url: "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=800&q=85",
  },
  {
    id: "forest-light",
    label: "Forest light",
    url: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=800&q=85",
  },
] as const;

export type NotebookTemplate = {
  id: string;
  name: string;
  description: string;
};

export const NOTEBOOK_TEMPLATE_CATEGORIES = [
  {
    name: "Signature",
    templates: [
      {
        id: "client-project-kit",
        name: "Client project kit",
        description: "Keep scope, deliverables, contacts, and check-ins together.",
      },
      {
        id: "creator-calendar",
        name: "Creator content calendar",
        description: "Plan publishing across channels, formats, and metrics.",
      },
      {
        id: "executive-brief",
        name: "Executive decision brief",
        description: "Frame context, compare options, and record decisions.",
      },
      {
        id: "product-launch",
        name: "Product launch playbook",
        description: "Coordinate positioning, milestones, channels, and KPIs.",
      },
      {
        id: "quarterly-roadmap",
        name: "Quarterly product roadmap",
        description: "Sequence initiatives by quarter, owner, and status.",
      },
      {
        id: "research-dossier",
        name: "Research dossier",
        description: "Organize research questions, sources, findings, and synthesis.",
      },
    ],
  },
  {
    name: "Basic",
    templates: [
      { id: "blank", name: "Blank", description: "A clean page for anything." },
      { id: "lined", name: "Lined", description: "Classic ruled writing lines." },
      { id: "grid", name: "Grid", description: "A precise square grid." },
      { id: "dotted", name: "Dotted", description: "A flexible dotted page." },
      { id: "checklist", name: "Checklist", description: "Keep tasks clear and actionable." },
      { id: "meeting-notes", name: "Meeting notes", description: "Capture decisions and next steps." },
    ],
  },
  {
    name: "Planners",
    templates: [
      { id: "daily", name: "Daily planner", description: "Plan your day with intention." },
      { id: "weekly", name: "Weekly planner", description: "See the shape of your week." },
      { id: "monthly", name: "Monthly planner", description: "Keep the month in view." },
      { id: "habit-tracker", name: "Habit tracker", description: "Build routines one day at a time." },
      { id: "goal-planner", name: "Goal planner", description: "Break big goals into milestones." },
    ],
  },
  {
    name: "Creators",
    templates: [
      { id: "content-planning", name: "Content planning", description: "Shape your next big idea." },
      { id: "brainstorming", name: "Brainstorming", description: "Make room for new connections." },
      { id: "idea-journal", name: "Idea journal", description: "Capture sparks as they arrive." },
      { id: "storyboard", name: "Storyboard", description: "Map scenes and visual sequences." },
      { id: "scriptwriting", name: "Scriptwriting", description: "Shape dialogue and story beats." },
    ],
  },
  {
    name: "Learning",
    templates: [
      { id: "study-notes", name: "Study notes", description: "Organize concepts as you learn." },
      { id: "cornell-notes", name: "Cornell notes", description: "A proven system for recall." },
      { id: "research", name: "Research", description: "Gather sources and findings." },
      { id: "flashcards", name: "Flashcards", description: "Turn key facts into quick prompts." },
      { id: "reading-notes", name: "Reading notes", description: "Collect quotes and reflections." },
    ],
  },
  {
    name: "Developers",
    templates: [
      { id: "project-planning", name: "Project planning", description: "Turn a roadmap into a plan." },
      { id: "technical-notes", name: "Technical notes", description: "Document systems and details." },
      { id: "bug-tracker", name: "Bug tracker", description: "Record issues, causes, and fixes." },
      { id: "api-documentation", name: "API documentation", description: "Organize endpoints and examples." },
    ],
  },
] as const;

export const NOTEBOOK_TEMPLATES: NotebookTemplate[] =
  NOTEBOOK_TEMPLATE_CATEGORIES.reduce<NotebookTemplate[]>(
    (templates, category) => [...templates, ...category.templates],
    [],
  );

export function isNotebookTemplate(value: string): boolean {
  return NOTEBOOK_TEMPLATES.some((template) => template.id === value);
}

export function getNotebookCoverUrl(value: string): string | null {
  return NOTEBOOK_COVERS.find((cover) => cover.id === value)?.url ?? null;
}
