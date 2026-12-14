import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// Per-page <title>, description, canonical URL and robots for search engines
// and AI answer engines. One canonical address for everything:
// https://billai.technovanam.com (billai.technovanam.in redirects there, and
// the default *.web.app / *.firebaseapp.com addresses point their canonical
// link here too). Keep the public paths in step with public/sitemap.xml.
export const SITE_URL = "https://billai.technovanam.com";
const SITE_NAME = "Bill AI";

const PUBLIC_PAGES = {
  "/": {
    title: "Bill AI – GST Billing, Invoicing & Accounting Software for Indian Businesses",
    description:
      "Bill AI is GST billing and accounting software for Indian businesses: GST invoices, e-invoicing (IRN), GSTR-1, payment links with UPI and cards, inventory, payroll and reports, with an AI assistant.",
  },
  "/features": {
    title: "Features – GST Invoicing, E-invoice, Inventory & Reports | Bill AI",
    description:
      "Everything in Bill AI: GST-compliant invoices, e-invoicing and GSTR-1 upload, quotations, delivery challans, recurring invoices, online payments, inventory, payroll, ledgers and an AI assistant.",
  },
  "/solutions": {
    title: "Solutions for Retailers, Wholesalers & Service Businesses | Bill AI",
    description:
      "How retailers, wholesalers, distributors, manufacturers and service businesses across India run billing, GST and accounts on Bill AI.",
  },
  "/contact": {
    title: "Contact us | Bill AI",
    description: "Talk to the Bill AI team about GST billing for your business, ask for an account, or get help with the one you have.",
  },
  "/privacy": {
    title: "Privacy Policy | Bill AI",
    description: "How Bill AI collects, uses and protects your business data, under India's Digital Personal Data Protection Act, 2023.",
  },
  "/terms": {
    title: "Terms & Conditions | Bill AI",
    description: "The terms for using Bill AI, GST billing and accounting software by Techno Vanam Innovations.",
  },
  "/refund-policy": {
    title: "Refund Policy | Bill AI",
    description: "Cancellations, autopay and refunds for Bill AI subscriptions.",
  },
  "/signin": {
    title: "Sign in | Bill AI",
    description: "Sign in to your Bill AI account, or try the live demo.",
  },
  "/signup": {
    title: "Request an account | Bill AI",
    description: "Ask for a Bill AI account for your business. We set it up for you, with sample data, so you can start right away.",
  },
};

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export default function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
    const page = PUBLIC_PAGES[path];
    if (page) {
      const url = `${SITE_URL}${path === "/" ? "/" : path}`;
      document.title = page.title;
      setMeta("name", "description", page.description);
      setMeta("name", "robots", path === "/signin" || path === "/signup" ? "noindex, follow" : "index, follow");
      setMeta("property", "og:title", page.title);
      setMeta("property", "og:description", page.description);
      setMeta("property", "og:url", url);
      setMeta("name", "twitter:title", page.title);
      setMeta("name", "twitter:description", page.description);
      setCanonical(url);
    } else {
      // App screens, admin portal and payment links: private, never indexed.
      document.title = SITE_NAME;
      setMeta("name", "robots", "noindex, nofollow");
      setCanonical(`${SITE_URL}/`);
    }
  }, [pathname]);

  return null;
}
