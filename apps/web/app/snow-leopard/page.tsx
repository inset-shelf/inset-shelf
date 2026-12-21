import type { Metadata } from "next";

import { Dashboard } from "@/components/snow-leopard/dashboard";

// Private: not in a sitemap or any link, and asks crawlers to stay away. The
// real protection is Cloudflare Access in front of this page and its API.
export const metadata: Metadata = {
  title: "Dashboard · Inset Shelf",
  robots: { follow: false, index: false },
};

const SnowLeopard = () => <Dashboard />;

export default SnowLeopard;
