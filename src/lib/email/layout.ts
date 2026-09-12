export const wrap = (body: string) => `
<div style="font-family: Arial, Helvetica, sans-serif; font-size: 18px; color: #141414; line-height: 1.5; max-width: 560px;">
  <h1 style="color: #e22b2b; font-size: 26px;">DARE to LOVE Sports Club</h1>
  ${body}
  <p style="margin-top: 32px; color: #555;">Questions? Reply to this email or text 416-712-9992.</p>
</div>`;

/** PKLball+ is the club's sister booking site, sharing courts and spots with this one. */
export const sisterSite = `
  <p style="margin-top: 24px; padding: 12px 16px; background: #f2f5f3; border: 2px solid #141414; border-radius: 10px;">
    <strong>Also on PKLball+.</strong> You can book these same courts on our sister site,
    <a href="https://pklballplus.com" style="color: #e22b2b; font-weight: bold;">pklballplus.com</a>.
  </p>`;
