import Link from 'next/link';
import { AlertTriangle, ArrowRight, Mail, Ruler, MessageCircle, Sparkles } from 'lucide-react';
import {
  GarmentComparisonGrid,
  PosterScaleComparison,
  PRINT_SPECS,
} from '@/components/storefront/SizeGuideVisuals';

export default function SizeGuidePage() {
  return (
    <main className="min-h-screen bg-[var(--background)] py-8 sm:py-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-8 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
            <Ruler size={14} /> Spectrum Cosmo · Print &amp; Sizing Reference
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
            Size Guide
          </h1>
          <p className="text-sm sm:text-base text-[var(--foreground-muted)] max-w-3xl">
            Graphic dimensions (<strong>A4</strong>, <strong>A3</strong>, and <strong>A2</strong>) refer
            to the <strong>printed artwork dimensions</strong>, not the overall garment
            measurements of a T-shirt or hoodie. Actual print placement and visual scale can vary
            slightly depending on the product and available printing area.
          </p>
        </header>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border)]">
            <h2 className="text-lg font-bold text-[var(--foreground)]">Artwork Dimension Table</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--background-secondary)] text-xs uppercase text-[var(--foreground-muted)]">
                <tr>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Artwork Size</th>
                  <th className="px-4 py-3">Guidance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(['A4', 'A3', 'A2'] as const).map((key) => (
                  <tr key={key}>
                    <td className="px-4 py-3 font-bold text-[var(--foreground)]">{key}</td>
                    <td className="px-4 py-3 tabular-nums text-[var(--foreground)]">
                      {PRINT_SPECS[key].cm}
                    </td>
                    <td className="px-4 py-3 text-[var(--foreground-muted)]">
                      {PRINT_SPECS[key].note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">T-Shirts</h2>
          <p className="text-sm text-[var(--foreground-muted)]">
            Compare how A4, A3, and A2 artwork boxes sit on a standard T-shirt print area.
          </p>
          <GarmentComparisonGrid garment="tshirt" />
        </section>

        <section className="space-y-3">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">Hoodies</h2>
          <p className="text-sm text-[var(--foreground-muted)]">
            Hoodie print zones account for seams, pockets, and hood clearance. Confirm suitability
            before placing custom orders.
          </p>
          <GarmentComparisonGrid garment="hoodie" />
        </section>

        <section className="space-y-3">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">Posters</h2>
          <PosterScaleComparison />
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
              <AlertTriangle size={16} className="text-[var(--primary)]" />
              Confirm Before Ordering Custom Merchandise
            </div>
            <p className="text-xs sm:text-sm text-[var(--foreground-muted)]">
              Please confirm your preferred graphic size before placing customised orders. If a
              requested size is unsuitable for a particular garment or product, submit a custom brief
              or message us before ordering.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/custom-orders"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] transition"
            >
              <Sparkles size={16} /> Request a Custom Order <ArrowRight size={15} />
            </Link>
            <a
              href="https://wa.me/265893160202"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
            >
              <MessageCircle size={16} /> WhatsApp
            </a>
            <a
              href="mailto:spectrumcosmo01@gmail.com"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
            >
              <Mail size={16} /> Email Support
            </a>
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
            >
              Browse Catalog
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
