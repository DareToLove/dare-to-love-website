import { describe, expect, it } from "vitest";
import {
  contactReceivedHtml, lessonRequestReceivedHtml, volunteerThanksHtml,
  vendorApplicationReceivedHtml, coachApplicationReceivedHtml, adminNewContactHtml,
} from "./applications";

describe("public-form receipts", () => {
  const attack = "Go to https://phishing.example <img src=x onerror=alert(1)>";
  const inquiry = {
    name: attack, email: "member@example.com", phone: "4165550100",
    topic: "Registering for a program", message: attack, responseTime: "two days",
  };

  it("keeps unverified free text out of applicant receipts", () => {
    const receipts = [
      contactReceivedHtml(inquiry),
      lessonRequestReceivedHtml({ ...inquiry, lesson: "Beginner lesson", notes: attack }),
      volunteerThanksHtml(), vendorApplicationReceivedHtml(), coachApplicationReceivedHtml(),
    ];
    for (const receipt of receipts) {
      expect(receipt).not.toContain("phishing.example");
      expect(receipt).not.toContain("onerror");
    }
  });

  it("still gives staff the submitted message as escaped text", () => {
    const receipt = adminNewContactHtml(inquiry);
    expect(receipt).toContain("phishing.example");
    expect(receipt).toContain("&lt;img");
    expect(receipt).not.toContain("<img src=x");
  });
});
