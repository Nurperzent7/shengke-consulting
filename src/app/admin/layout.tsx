import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin · Shengke Consulting",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full bg-[#F4EFE6] text-[#0A1C38]">
      {children}
    </div>
  );
}
