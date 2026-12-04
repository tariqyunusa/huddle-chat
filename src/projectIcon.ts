import { FolderKanban, BriefcaseBusiness, BookOpen, Code2, Lightbulb, Rocket } from "lucide-react";

export const projectIcons = {
  folder: FolderKanban,
  briefcase: BriefcaseBusiness,
  book: BookOpen,
  code: Code2,
  idea: Lightbulb,
  rocket: Rocket,
} as const;

export type ProjectIcon = keyof typeof projectIcons;

export function getProjectIcon(icon?: string | null) {
  return projectIcons[(icon as ProjectIcon) in projectIcons ? (icon as ProjectIcon) : "folder"];
}