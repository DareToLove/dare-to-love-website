/**
 * The club's own contact details, in one place.
 *
 * The e-transfer address was written out in three separate files - the pricing
 * page, the privacy page and the confirmation page - and now the night list
 * needs it too. An address a player sends money to is exactly the wrong thing
 * to have four copies of: the day it changes, the copy nobody remembers is the
 * one still taking payments.
 */
export const CLUB_EMAIL = "daretolovesportsclub@yahoo.com";

/**
 * The address members type, for text that leaves the site - the WhatsApp list
 * most of all. Fixed rather than read from NEXT_PUBLIC_SITE_URL, which is
 * localhost in development and could be a preview host anywhere else.
 */
export const CLUB_SITE = "daretolovesports.ca";
