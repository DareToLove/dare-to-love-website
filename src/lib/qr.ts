import "server-only";
import QRCode from "qrcode";

/**
 * A URL as an SVG QR code, rendered on the server so the page carries no
 * client library and the code works with JavaScript off - which on a printed
 * poster it always is.
 *
 * Error correction M: a gym-door printout gets creased and photographed at an
 * angle, and M survives that at a size that still fits on a page.
 */
export async function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
}
