"use client";

import { useState } from "react";
import { SERVICE_TYPES, OTHER_SERVICE_TYPE, SERVICE_TYPE_MAX } from "@/lib/vendor-application";

/**
 * Category dropdown for the partner application. Picking "Other" reveals a text
 * field; the server stores what was typed there instead of the word "Other",
 * so the column never fills up with uncategorised rows.
 */
export function ServiceTypeField({
  inputCls,
  labelCls,
}: {
  inputCls: string;
  labelCls: string;
}) {
  const [picked, setPicked] = useState("");

  return (
    <div>
      <label className={labelCls} htmlFor="serviceType">
        Type of service you provide
      </label>
      <select
        id="serviceType"
        name="serviceType"
        required
        value={picked}
        onChange={(e) => setPicked(e.target.value)}
        className={inputCls}
      >
        <option value="" disabled>
          Choose one…
        </option>
        {SERVICE_TYPES.map((type) => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
        <option value={OTHER_SERVICE_TYPE}>{OTHER_SERVICE_TYPE}</option>
      </select>

      {picked === OTHER_SERVICE_TYPE && (
        <div className="mt-4">
          <label className={labelCls} htmlFor="serviceTypeOther">
            Tell us what you do
          </label>
          <input
            id="serviceTypeOther"
            name="serviceTypeOther"
            required
            maxLength={SERVICE_TYPE_MAX}
            placeholder="Physiotherapy"
            className={inputCls}
          />
        </div>
      )}
    </div>
  );
}
