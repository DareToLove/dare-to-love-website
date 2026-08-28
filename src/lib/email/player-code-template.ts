import { publicSiteOrigin } from "@/lib/site-url";
import { CODE_LENGTH } from "@/lib/player-signin";

const PRODUCTION_ORIGIN = "https://daretolovesports.ca";

function emailAssetOrigin(): string {
  const configured = publicSiteOrigin();
  return configured.startsWith("https://") ? configured : PRODUCTION_ORIGIN;
}

/** Branded, code-only player email. It deliberately contains no authentication link. */
export function playerCodeEmailHtml(code: string, origin: string = emailAssetOrigin()): string {
  const digits = code.replace(/\D/g, "").slice(0, CODE_LENGTH);
  return `<!doctype html>
<html lang="en">
  <body style="margin:0; padding:0; background:#f2f5f3; color:#141414; font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f2f5f3; padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px; background:#ffffff; border:2px solid #141414; border-radius:14px; overflow:hidden;">
          <tr>
            <td style="padding:22px 28px; background:#141414;">
              <img src="${origin}/logo-white.png" width="190" alt="DARE to LOVE Sports Club" style="display:block; width:190px; max-width:100%; height:auto;" />
            </td>
          </tr>
          <tr>
            <td>
              <img src="${origin}/images/community-group.jpg" width="556" alt="DARE to LOVE Sports Club community" style="display:block; width:100%; max-height:210px; object-fit:cover;" />
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px 34px;">
              <p style="margin:0 0 8px; color:#e22b2b; font-size:14px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase;">Member access</p>
              <h1 style="margin:0 0 16px; font-size:30px; line-height:1.1; text-transform:uppercase;">Your ${CODE_LENGTH}-digit code</h1>
              <p style="margin:0 0 22px; font-size:18px; line-height:1.5;">Enter this code on the DARE to LOVE sign-up screen. There is no sign-in link to click.</p>
              <div style="margin:0 0 22px; padding:18px; border:2px solid #141414; border-radius:10px; background:#fff4b8; text-align:center; font-size:36px; font-weight:800; letter-spacing:8px;">${digits}</div>
              <p style="margin:0 0 12px; font-size:16px; line-height:1.5;">Use it promptly. The code works once. If you did not request it, you can safely ignore this email.</p>
              <p style="margin:24px 0 0; color:#555; font-size:15px; line-height:1.5;">Questions? Reply to this email or text 416-712-9992.</p>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
