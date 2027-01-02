import Link from 'next/link';
import { Calculator, Clock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';

export default function ReturnsAndExchangesPage() {
  return (
    <main className="min-h-screen bg-[var(--background)] font-sans py-8 sm:py-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
            Spectrum Cosmo · Customer Care Policy
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
            Returns &amp; Exchanges
          </h1>
          <p className="text-sm sm:text-base text-[var(--foreground-muted)]">
            Clear distinction between order discrepancies (incorrect items) and preference-based
            product exchanges. Assessments are completed before any refund, replacement, or exchange
            credit is finalised.
          </p>
        </header>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock size={20} className="text-[var(--primary)] shrink-0" />
            <h2 className="text-xl font-bold text-[var(--foreground)]">
              A. Incorrect Items &amp; Order Discrepancies
            </h2>
          </div>
          <p className="text-sm text-[var(--foreground-muted)]">
            If you receive an item different from what you ordered—such as a wrong product,
            different design/variation, or item not matching agreed specifications—you must contact
            Spectrum Cosmo <strong>within 24 hours of receiving the item</strong>.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--foreground-muted)]">
            <li>
              Once verified as a Spectrum Cosmo discrepancy, we may arrange a replacement with the
              correct item or a refund where a suitable replacement cannot be provided or another
              resolution is agreed.
            </li>
            <li>
              Photographs, order details, and supporting evidence may be required to verify the
              complaint.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-5">
          <div className="flex items-center gap-2.5">
            <RefreshCw size={20} className="text-[var(--primary)] shrink-0" />
            <h2 className="text-xl font-bold text-[var(--foreground)]">B. Exchanges</h2>
          </div>
          <p className="text-sm text-[var(--foreground-muted)]">
            Preference-based exchanges for another eligible item are subject to a{' '}
            <strong>10% deduction</strong> from the original purchase value and product
            availability.
          </p>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
              <Calculator size={16} className="text-[var(--primary)]" />
              Example Exchange Calculation (Chain Bracelet → Spider-Man Mask)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-[var(--border)] tabular-nums">
                  <tr>
                    <td className="py-2 text-[var(--foreground-muted)]">
                      Original purchase value (chain bracelet)
                    </td>
                    <td className="py-2 text-right font-semibold text-[var(--foreground)]">
                      MK20,000
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-[var(--foreground-muted)]">Exchange deduction (10%)</td>
                    <td className="py-2 text-right font-semibold text-red-600">-MK2,000</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold text-[var(--foreground)]">
                      Available exchange credit
                    </td>
                    <td className="py-2 text-right font-bold text-[var(--foreground)]">
                      MK18,000
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[var(--foreground-muted)]">
              If the replacement product costs more than MK18,000, you pay the difference. If it
              costs less, any remaining balance is not automatically refundable as cash and is
              handled subject to Spectrum Cosmo&apos;s approval.
            </p>
          </div>

          <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--foreground-muted)]">
            <li>
              Items must be returned in acceptable, resalable condition without misuse, intentional
              damage, or excessive wear.
            </li>
            <li>Retain original packaging where reasonably possible and contact us before shipping.</li>
            <li>
              Custom-made or personalised products generally do not qualify for preference-based
              exchanges unless there is a supply discrepancy or an alternative arrangement is
              approved.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-[var(--primary)] shrink-0" />
            <h2 className="text-xl font-bold text-[var(--foreground)]">
              C. How to Request a Return or Exchange
            </h2>
          </div>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-[var(--foreground-muted)]">
            <li>Contact Spectrum Cosmo through our official customer support channels.</li>
            <li>Provide your order details and clearly describe the issue or requested swap.</li>
            <li>Include photographs where necessary.</li>
            <li>Wait for confirmation and instructions before returning any product.</li>
            <li>After inspection and assessment, we will communicate the available resolution.</li>
          </ol>
          <div className="pt-2 flex flex-wrap gap-3">
            <a
              href="https://wa.me/265893160202"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-white"
            >
              WhatsApp Support
            </a>
            <a
              href="mailto:spectrumcosmo01@gmail.com"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)]"
            >
              <Mail size={16} /> Email Support
            </a>
            <Link
              href="/account/tracking"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)]"
            >
              Track Order
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
