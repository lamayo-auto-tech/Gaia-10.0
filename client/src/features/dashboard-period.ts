// Keep the UI's inclusive period limit aligned with the dashboard API.
export function validDashboardPeriod(from: string, to: string): boolean {
  const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) &&
      new Date(timestamp).toISOString().slice(0, 10) === value;
  };
  if (!validDate(from) || !validDate(to)) return false;
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  return days >= 1 && days <= 90;
}

export function dashboardPeriodKey(workspaceId: string, from: string, to: string): string {
  return JSON.stringify([workspaceId, from, to]);
}
