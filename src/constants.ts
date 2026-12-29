import type { DomainSignals } from "./types.js";

export const VERSION = "0.6.0";

export const DEFAULT_USER_AGENT =
  `VeilTrace/${VERSION} (+https://github.com/ustaz34/veiltrace)`;

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_BUNDLES = 3;
export const DEFAULT_MAX_BUNDLE_BYTES = 1_500_000;
export const DEFAULT_MAX_HTML_BYTES = 3_000_000;
export const DEFAULT_CONCURRENCY = 6;
export const DEFAULT_CLUSTER_THRESHOLD = 30;
export const HIGH_SCORE = 70;

/** Highest score a pair can reach on supporting evidence alone. */
export const SUPPORTING_ONLY_CAP = DEFAULT_CLUSTER_THRESHOLD - 1;

/** Certificates covering more organisations than this are shared hosting, not one operator. */
export const MAX_SAN_ORGANISATIONS = 8;

export const GENERIC_CDN_SUFFIXES: readonly string[] = [
  "googleapis.com",
  "gstatic.com",
  "google.com",
  "google-analytics.com",
  "googletagmanager.com",
  "doubleclick.net",
  "cloudflare.com",
  "cloudflaressl.com",
  "cloudflareinsights.com",
  "jsdelivr.net",
  "cdnjs.cloudflare.com",
  "unpkg.com",
  "facebook.com",
  "facebook.net",
  "fbcdn.net",
  "stripe.com",
  "hcaptcha.com",
  "recaptcha.net",
  "sentry.io",
  "youtube.com",
  "youtu.be",
  "vimeo.com",
  "w3.org",
  "schema.org",
  "mozilla.org",
  "reactjs.org",
  "nextjs.org",
  "vitejs.dev",
  "github.com",
  "githubusercontent.com",
  "npmjs.org",
  "twitter.com",
  "x.com",
  "linkedin.com",
  "instagram.com",
  "tiktok.com",
  "apple.com",
  "microsoft.com",
  "clarity.ms",
  "intercom.io",
  "crisp.chat",
  "posthog.com",
  "hotjar.com",
  "segment.io",
  "amplitude.com",
  "mixpanel.com",
  "datadoghq.com",
  "vercel.app",
  "vercel-dns.com",
  "vercel-insights.com",
  "netlify.app",
  "pages.dev",
  "fastly.net",
  "cloudfront.net",
  "example.com",
  "localhost",
  // Maps, search, media
  "ytimg.com", "youtube-nocookie.com", "googlevideo.com", "ggpht.com",
  "googleusercontent.com", "googlesyndication.com", "googleadservices.com",
  "googletagservices.com", "archive.org", "t.me", "threads.net", "ampproject.org", "ampproject.net",
  "mapbox.com", "openstreetmap.org", "algolia.net", "algolianet.com",
  "algolia.com", "cloudinary.com", "imgix.net", "unsplash.com", "gravatar.com",
  "giphy.com", "spotify.com", "soundcloud.com", "twitch.tv", "wistia.com",
  "wistia.net", "jwplayer.com", "typekit.net", "fontawesome.com", "bunny.net",
  "b-cdn.net", "akamaized.net", "akamaihd.net", "azureedge.net",
  "windows.net", "azure.com", "azurewebsites.net", "office.com", "live.com",
  "bing.com", "yahoo.com", "yandex.ru", "yandex.com", "yandex.net",
  // AI, auth, payments
  "openai.com", "anthropic.com", "auth0.com", "okta.com", "clerk.com",
  "clerk.dev", "paypal.com", "paypalobjects.com", "braintreegateway.com",
  "braintree-api.com", "adyen.com", "klarna.com", "iyzipay.com", "iyzico.com",
  "paytr.com", "coinbase.com", "walletconnect.com", "walletconnect.org",
  "infura.io", "alchemy.com",
  // Marketing, support, analytics
  "hubspot.com", "hubapi.com", "hsforms.com", "hsforms.net", "hs-scripts.com",
  "hs-analytics.net", "hs-banner.com", "mailchimp.com", "list-manage.com",
  "klaviyo.com", "intercomcdn.com", "zendesk.com", "zdassets.com", "zopim.com",
  "tawk.to", "drift.com", "driftt.com", "livechatinc.com", "freshchat.com",
  "segment.com", "optimizely.com", "fullstory.com", "logrocket.com",
  "logrocket.io", "lr-ingest.io", "bugsnag.com", "nr-data.net", "newrelic.com",
  "browser-intake-datadoghq.com", "browser-intake-datadoghq.eu",
  "launchdarkly.com", "statsig.com", "statsigapi.net", "plausible.io",
  "matomo.cloud", "onesignal.com", "pusher.com", "ably.io", "branch.io",
  "app.link", "appsflyer.com", "adjust.com", "criteo.com", "criteo.net",
  "taboola.com", "outbrain.com", "pinterest.com", "pinimg.com", "reddit.com",
  "redditstatic.com", "snapchat.com", "sc-static.net", "whatsapp.com",
  "telegram.org", "discord.com", "slack.com", "calendly.com", "typeform.com",
  "trustpilot.com", "cookiebot.com", "cookielaw.org", "onetrust.com",
  "usercentrics.eu", "iubenda.com", "ethyca.com", "vali.email",
  // Site builders and hosts
  "shopify.com", "shopifycdn.com", "shopifysvc.com", "wix.com", "wixstatic.com",
  "parastorage.com", "squarespace.com", "squarespace-cdn.com", "webflow.com",
  "webflow.io", "website-files.com", "wordpress.com", "wordpress.org", "wp.com",
  "contentful.com", "ctfassets.net", "sanity.io", "prismic.io",
  "storyblok.com", "vercel.com", "vercel-scripts.com", "netlify.com",
  "herokuapp.com", "heroku.com", "onrender.com", "fly.dev", "workers.dev",
  "github.io", "gitlab.com", "bitbucket.org", "atlassian.com", "atlassian.net",
  "ipify.org", "ipapi.co", "ipinfo.io", "jquery.com", "bootstrapcdn.com",
  "polyfill.io", "esm.sh", "skypack.dev",
];

export const GENERIC_SPF_INCLUDES = new Set<string>([
  "_spf.google.com",
  "spf.protection.outlook.com",
  "servers.mcsv.net",
  "sendgrid.net",
  "mailgun.org",
  "amazonses.com",
  "_spf.yandex.net",
  "spf.mandrillapp.com",
  "spf.mtasv.net",
  "spf.brevo.com",
  "spf.sendinblue.com",
  "mail.zendesk.com",
  "spf.hubspotemail.net",
  "_spf.mx.cloudflare.net",
  "_spf.salesforce.com",
  "zoho.com",
  "zoho.eu",
  "zohomail.com",
  "icloud.com",
  "mx.ovh.com",
  "secureserver.net",
  "spf.privateemail.com",
  "_spf.hostinger.com",
  "_spf.mail.hostinger.com",
  "spf.titan.email",
  "spf.mailjet.com",
  "_spf.mlsend.com",
  "spf.sendgrid.net",
  "eu.mailgun.org",
  "_spf.google.com.",
  "shops.shopify.com",
  "spf.mailersend.net",
  "helpscoutemail.com",
  "spf.tipalti.com",
  "spf.fundraiseup.com",
  "stspg-customer.com",
  "cust-spf.exacttarget.com",
  "aspmx.pardot.com",
  "et._spf.pardot.com",
  "mktomail.com",
  "_spf.createsend.com",
  "spf.constantcontact.com",
  "_spf.psm.knowbe4.com",
  "_spf.atlassian.net",
  "_spf.qualtrics.com",
  "spf.workday.com",
]);

/** Mailboxes run by DMARC vendors or registrars and shared by all of their customers. */
export const GENERIC_DMARC_MAILBOXES = new Set<string>([
  "dmarc_rua@emaildefense.proofpoint.com",
  "dmarc_ruf@emaildefense.proofpoint.com",
  "dmarc_agg@vali.email",
  "dmarc_agg@dmarc.250ok.net",
  "dmarc_fr@dmarc.250ok.net",
  "dmarc_rua@onsecureserver.net",
  "dmarc_ruf@onsecureserver.net",
  "rua@dmarc.brevo.com",
  "d@rua.agari.com",
  "d@ruf.agari.com",
  "reports@dmarc.cyber.dhs.gov",
]);

/**
 * Tokens issued for a certificate. A CDN places its own on every customer's
 * domain, so two unrelated sites can carry the same one.
 */
export const CERTIFICATE_TOKEN =
  /^(?:_?globalsign|digicert|sectigo|comodo|entrust|godaddy|ssl|swisssign|certum)[a-z-]*-verification=/;

/** Report collectors that a platform adds for every site it serves. */
export const GENERIC_REPORTING_SUFFIXES: readonly string[] = [
  "nel.cloudflare.com",
  "csp.withgoogle.com",
  "nel.heroku.com",
  "csp-reporting.cloudflare.com",
];

/** Header families sent by frameworks, hosts and CDNs rather than by the operator. */
export const NOISE_HEADER_PREFIXES: readonly string[] = [
  "x-amz-", "x-vercel-", "x-nextjs-", "x-nf-", "x-drupal-", "x-wp-", "x-wix-",
  "x-shopify-", "x-shopid", "x-shardid", "x-sorting-hat-", "x-storefront-",
  "x-github-", "x-fastly-", "x-akamai-", "x-azure-", "x-ms-", "x-msedge-",
  "x-goog", "x-guploader-", "x-envoy-", "x-kong-", "x-varnish", "x-litespeed-",
  "x-turbo-", "x-sucuri-", "x-aspnet", "x-cache", "x-cdn", "x-ratelimit-",
  "x-magento-", "x-proxy-", "x-edge-", "x-b3-", "x-datadog-", "x-hubspot-",
  "x-hs-", "x-served", "x-backend", "x-request", "x-correlation", "x-trace",
];

export const NOISE_HEADERS = new Set<string>([
  "date",
  "content-type",
  "content-length",
  "connection",
  "keep-alive",
  "etag",
  "last-modified",
  "age",
  "cache-control",
  "expires",
  "vary",
  "server",
  "accept-ranges",
  "content-encoding",
  "transfer-encoding",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "x-xss-protection",
  "referrer-policy",
  "cf-ray",
  "cf-cache-status",
  "cf-mitigated",
  "cf-apo-via",
  "x-vercel-id",
  "x-vercel-cache",
  "x-amz-cf-id",
  "x-amz-cf-pop",
  "x-served-by",
  "x-timer",
  "x-cache",
  "x-cache-hits",
  "x-request-id",
  "alt-svc",
  "nel",
  "set-cookie",
  "location",
  "via",
  "access-control-allow-origin",
  "x-powered-by",
  "x-clacks-overhead",
  "x-client-ip",
  "x-generator",
  "x-robots-tag",
  "x-pingback",
  "x-redirect-by",
  "x-ua-compatible",
  "x-permitted-cross-domain-policies",
  "x-download-options",
  "x-dns-prefetch-control",
  "x-runtime",
  "x-response-time",
  "x-content-security-policy",
  "x-webkit-csp",
  "x-hacker",
  "x-ac",
  "x-dc",
  "x-iinfo",
  "x-contextid",
  "x-accel-expires",
  "x-accel-version",
  "x-middleware-rewrite",
  "x-matched-path",
  "x-oss-request-id",
  "x-device",
  "x-host",
  "x-server",
  "x-via",
  "x-version",
]);

export interface SignalRule {
  key: keyof DomainSignals;
  label: string;
  weight: number;
}

export const SIGNAL_RULES: readonly SignalRule[] = [
  { key: "dnsVerifications", label: "Sahiplik Doğrulama Token'ı", weight: 50 },
  { key: "redirectTargets", label: "Yönlendirme Hedefi", weight: 45 },
  { key: "siteIdentity", label: "Sayfadaki İşletici Bilgisi", weight: 35 },
  { key: "infraHosts", label: "Diğer Sitenin Sunucusu", weight: 25 },
  { key: "telemetryIds", label: "Analitik veya SaaS Kimliği", weight: 45 },
  { key: "dmarcTargets", label: "DMARC Rapor Adresi", weight: 40 },
  { key: "reportingEndpoints", label: "HTTP Raporlama Ucu", weight: 40 },
  {
    key: "waybackDeletedTraces",
    label: "Silinmiş İz (Wayback)",
    weight: 40,
  },
  {
    key: "bundleGhostConstants",
    label: "JS Paketindeki Adres",
    weight: 35,
  },
  { key: "securityTxtSignals", label: "security.txt Kaydı", weight: 35 },
  { key: "tlsSanDomains", label: "Ortak TLS Sertifikası", weight: 30 },
  { key: "cspCustomDomains", label: "CSP'de İzin Verilen Adres", weight: 25 },
  { key: "faviconHashes", label: "Favicon Özeti", weight: 20 },
  { key: "spfIncludes", label: "SPF Include Kaydı", weight: 15 },
  { key: "customHeaderSignature", label: "Özel HTTP Başlığı", weight: 10 },
];
