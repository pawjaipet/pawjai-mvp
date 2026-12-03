type DogAgeSource = {
  birth_month?: string | null;
  age_months?: number | null;
  created_at?: string | null;
};

// Calendar months in Thailand, not a made-up day of birth.
export function currentMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find(p => p.type === "year")!.value}-${parts.find(p => p.type === "month")!.value}`;
}

function monthIndex(value: string): number | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2}(?:T.*| .*)?)?$/.exec(value);
  return match ? Number(match[1]) * 12 + Number(match[2]) - 1 : null;
}

export function parseBirthMonth(value: string, now = new Date()): string | null {
  if (!value) return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value < "1900-01" || value > currentMonth(now)) {
    throw new Error("Choose a valid birth month and year, not in the future (Gregorian year).");
  }
  return `${value}-01`;
}

export function birthMonthFromLegacy(age: number | null | undefined, recordedAt: string | null | undefined): string | null {
  if (age == null || !Number.isInteger(age) || age < 0 || !recordedAt) return null;
  const recorded = new Date(recordedAt);
  if (!Number.isFinite(recorded.getTime())) return null;
  const index = monthIndex(currentMonth(recorded))! - age;
  return `${Math.floor(index / 12).toString().padStart(4, "0")}-${(index % 12 + 1).toString().padStart(2, "0")}-01`;
}

export function dogAgeMonths(dog: DogAgeSource, now = new Date()): number | null {
  if (dog.birth_month === null) return null;
  const birth = dog.birth_month ?? birthMonthFromLegacy(dog.age_months, dog.created_at);
  if (!birth) return dog.created_at ? null : dog.age_months ?? null;
  const start = monthIndex(birth);
  const end = monthIndex(currentMonth(now));
  if (start === null || end === null || start > end) return null;
  return end - start;
}
