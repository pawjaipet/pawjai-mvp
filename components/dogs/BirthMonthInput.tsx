"use client";

import { useState } from "react";
import { currentMonth } from "@/utils/dog-age";

export default function BirthMonthInput({ value, estimated = true, error, className }: { value?: string | null; estimated?: boolean; error?: string; className?: string }) {
  const [month, setMonth] = useState(value?.slice(0, 7) ?? "");
  return <div>
    <input aria-label="Birth month and year" aria-invalid={!!error} name="birth_month" type="month" min="1900-01" max={currentMonth()} value={month} onChange={event => setMonth(event.target.value)} className={className} />
    <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="birth_month_estimated" value="true" defaultChecked={estimated} />Estimated birth month</label>
  </div>;
}
