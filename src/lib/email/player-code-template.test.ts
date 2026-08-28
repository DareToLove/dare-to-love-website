import { describe, expect, it } from "vitest";
import { playerCodeEmailHtml } from "./player-code-template";

describe("playerCodeEmailHtml", () => {
  it("uses club assets and presents only the configured numeric code", () => {
    const html = playerCodeEmailHtml("12345678", "https://daretolovesports.ca");

    expect(html).toContain('src="https://daretolovesports.ca/logo-white.png"');
    expect(html).toContain('src="https://daretolovesports.ca/images/community-group.jpg"');
    expect(html).toContain(">12345678</div>");
    expect(html).toContain("There is no sign-in link to click");
    expect(html).not.toMatch(/ConfirmationURL|action_link|auth\/v1\/verify/i);
  });
});
