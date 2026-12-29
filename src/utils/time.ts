const MS_PER_SECOND = 1000;
const JST_OFFSET_SECONDS = 9 * 3600;
const SECONDS_PER_DAY = 86400;

export function getLocalDateKey(epochSecond: number): string {
  const d = new Date(epochSecond * MS_PER_SECOND);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getLocalDateKeyFromDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** AtCoder streaks use JST (UTC+9) calendar dates. */
export function getJstDateKey(epochSecond: number): string {
  return new Date((epochSecond + JST_OFFSET_SECONDS) * MS_PER_SECOND).toISOString().slice(0, 10);
}

export function jstDateKeyToDayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / (SECONDS_PER_DAY * MS_PER_SECOND));
}

export function parseDateInputValue(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  return date;
}

const dateShortFmt = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatShortDate(date: Date): string {
  return dateShortFmt.format(date);
}

export function formatTimestamp(epochSecond: number): string {
  if (!epochSecond) return "Permanent";
  return dateTimeFmt.format(new Date(epochSecond * MS_PER_SECOND));
}

export function formatDateInput(date: Date): string {
  return getLocalDateKeyFromDate(date);
}

export function formatContestElapsed(seconds: number): string {
  if (seconds < 0) return "Pre";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
