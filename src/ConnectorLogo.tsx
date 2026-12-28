export const connectorLogos: Record<string, { logo: string; darkLogo?: string }> = {
  github: { logo: "/logos/GitHub_light.svg", darkLogo: "/logos/GitHub_dark.svg" },
  "google-drive": { logo: "/logos/drive.svg" },
  slack: { logo: "/logos/slack.svg" },
  gmail: { logo: "/logos/gmail.svg" },
  notion: { logo: "/logos/notion.svg", darkLogo: "/logos/notion-dark.svg" },
  linear: { logo: "/logos/linear.svg" },
  jira: { logo: "/logos/jira.svg" },
  confluence: { logo: "/logos/confluence.svg" },
};

export default function ConnectorLogo({ id, className = "size-6" }: { id: string; className?: string }) {
  const entry = connectorLogos[id];
  if (!entry) return null;
  return <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center ${className}`}>
    <img src={entry.logo} alt="" className={`size-full object-contain ${entry.darkLogo ? "connector-logo-light" : ""}`} />
    {entry.darkLogo && <img src={entry.darkLogo} alt="" className="connector-logo-dark size-full object-contain" />}
  </span>;
}
