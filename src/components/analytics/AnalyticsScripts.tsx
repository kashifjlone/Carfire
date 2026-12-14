"use client";

import React from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

interface AnalyticsScriptsProps {
  tenantMetaPixelId?: string;
  tenantGaId?: string;
}

export function AnalyticsScripts({ tenantMetaPixelId, tenantGaId }: AnalyticsScriptsProps) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/super-admin")) {
    return null;
  }

  const gaId = (tenantGaId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "").trim();
  const metaPixelId = (tenantMetaPixelId || process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();

  return (
    <>
      {gaId && /^(G|GT|AW)-[A-Z0-9]{4,20}$/i.test(gaId) && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
            strategy="afterInteractive"
          />
          <Script id="carfire-ga4-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${gaId}');`}
          </Script>
        </>
      )}

      {metaPixelId && /^\d{5,20}$/.test(metaPixelId) && (
        <Script id="carfire-meta-pixel-init" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js'); fbq('init', '${metaPixelId}'); fbq('track', 'PageView');`}
        </Script>
      )}
    </>
  );
}
