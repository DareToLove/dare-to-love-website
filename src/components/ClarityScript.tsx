import Script from "next/script";

/**
 * Microsoft Clarity: click and scroll heatmaps, session replay, and rage-click
 * detection for the public site.
 *
 * Deliberately scoped to the public layout, never the admin or partner portal -
 * those pages show members' names, phone numbers, and payment status, and none
 * of that belongs in a replay.
 *
 * Off unless NEXT_PUBLIC_CLARITY_PROJECT_ID is set, and off outside production,
 * so local clicking around never pollutes the real data.
 *
 * Fields people type are masked: Clarity masks input values by default, and the
 * registration and partner forms carry data-clarity-mask as a second line of
 * defence. Anything that changes those forms should keep that attribute.
 */
export function ClarityScript() {
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
  if (!projectId || process.env.NODE_ENV !== "production") return null;

  return (
    <Script id="ms-clarity" strategy="afterInteractive">
      {`(function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
      })(window, document, "clarity", "script", ${JSON.stringify(projectId)});`}
    </Script>
  );
}
