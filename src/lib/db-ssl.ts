/**
 * Reading the database CA certificate out of the environment.
 *
 * Aiven serves MySQL over TLS signed by their own project CA, which no public
 * root store knows about. Without the CA we can only take the certificate on
 * faith (`rejectUnauthorized: false`), which encrypts the connection but proves
 * nothing about who is on the other end. Supplying the CA turns that back into
 * a real identity check.
 */

const PEM = /-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/;

/**
 * A pasted CA certificate, or null if there isn't a usable one.
 *
 * Hosting dashboards are inconsistent about multi-line secrets: some keep the
 * real newlines, others store the two characters `\` and `n`. Both are accepted
 * because the difference is invisible to whoever pasted it.
 *
 * Returns null rather than throwing on junk input. A malformed value here would
 * otherwise fail at pool creation, which is to say on the first query of the
 * first request - a typo in an env var would take the whole site down instead of
 * downgrading one security property.
 */
export function normalizeCaCert(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const pem = raw.replace(/\n/g, "\n").trim();
  return PEM.test(pem) ? pem : null;
}
