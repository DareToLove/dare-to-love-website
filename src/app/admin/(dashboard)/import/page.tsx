import { ImportForm } from "@/components/ImportForm";

export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl uppercase mb-6">Import registrants</h1>
      <p className="text-lg mb-2">
        For people who already paid but were never registered. Paste CSV with this header:
      </p>
      <pre className="rounded-xl bg-court border-2 border-ink p-3 text-sm overflow-x-auto mb-6">
first_name,last_name,email,phone,age_bracket,skill_level,location_name,package_label,amount_paid
      </pre>
      <p className="text-lg mb-6">
        An optional <code>dob</code> column (<code>YYYY-MM-DD</code>) sets the birth date, which
        overrides <code>age_bracket</code> and turns on the birthday greeting.
      </p>
      <p className="text-lg mb-6">
        Age brackets: <code>under18</code>, <code>18-49</code>, <code>50-64</code>, <code>65plus</code>.
        Imported rows are saved as <strong>paid (manual)</strong>. Rows matching an existing
        registration (same email + location + package) are skipped.
      </p>
      <ImportForm />
    </div>
  );
}
