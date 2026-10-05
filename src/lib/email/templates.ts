/** Public email API. Templates are grouped by the workflow that sends them. */
export { esc } from "./html";
export {
  confirmationHtml,
  etransferInstructionsHtml,
  paymentReminderHtml,
  sessionCancelledHtml,
  adminNewRegistrationHtml,
  type SessionSummary,
  type RedeemedCode,
  type GiftCode,
} from "./templates/registration";
export {
  vendorApplicationReceivedHtml,
  adminNewVendorApplicationHtml,
  vendorApprovedHtml,
  volunteerThanksHtml,
  adminNewVolunteerHtml,
  contactReceivedHtml,
  adminNewContactHtml,
  lessonRequestReceivedHtml,
  adminNewLessonRequestHtml,
  coachApplicationReceivedHtml,
  adminNewCoachApplicationHtml,
  type LessonRequestSummary,
  type VendorApplicationSummary,
  type VolunteerSummary,
  type ContactInquirySummary,
} from "./templates/applications";
export {
  membershipStartedHtml,
  membershipCancelledHtml,
  membershipPaymentFailedHtml,
} from "./templates/membership";
export {
  rewardGrantedHtml,
  birthdayHtml,
  blastHtml,
  newPlayerCodesHtml,
  type NewPlayerCodeLine,
} from "./templates/community";
export { subConfirmationHtml, consentRequestHtml, subAppointedHtml } from "./templates/attendance";
export {
  shopEtransferHtml,
  shopPaidHtml,
  adminShopOrderHtml,
  adminShopInterestHtml,
  type ShopOrderSummary,
} from "./templates/shop";
export { cancellationNoticeHtml, type CancellationNotice } from "./templates/cancellation";
export { codeGrantedHtml, adminCodeRequestHtml } from "./templates/code-request";
