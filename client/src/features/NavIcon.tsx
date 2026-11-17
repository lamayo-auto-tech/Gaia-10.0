const paths: Record<string, string> = {
  billing: "M3 5h18v14H3zM3 9h18M6 15h5",
  operations: "M3 4h7v6H3zM14 14h7v6h-7zM14 4h7v6h-7zM6 10v7h8M10 7h4",
  inventory: "M3 5h18v4H3zM5 9v11h14V9M9 13h6M9 16h6",
  home: "M3 10 12 3l9 7v10H4V10m5 10v-7h6v7",
  campaigns: "M4 5h16v5H4zM4 14h6v6H4zM14 14h6v6h-6z",
  campaign_center: "M4 3h16v6H4zM4 12h7v9H4zM14 12h6v4h-6zM14 19h6",
  native_campaigns: "M4 4h6v6H4zM14 14h6v6h-6zM14 4h6v6h-6zM7 10v7h7M10 7h4",
  messages: "M4 4h16v12H9l-5 4zM8 8h8M8 12h5",
  drafts: "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h5",
  connections: "M8 3v5m8-5v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v4",
  assistant: "m12 3 2.7 6.3L21 12l-6.3 2.7L12 21l-2.7-6.3L3 12l6.3-2.7z",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2m0-12.8-2.2 2.2m-8.4 8.4-2.2 2.2",
  help: "M9 8a3 3 0 1 1 4 3c-1 0-1 2-1 3m0 3v1M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20",
};
export default function NavIcon({ kind }: { kind: string }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind] ?? paths.home} />
    </svg>
  );
}
