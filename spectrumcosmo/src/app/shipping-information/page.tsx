import Link from 'next/link';
import { Bike, Clock, Mail, PackageCheck, Truck } from 'lucide-react';

export default function ShippingInformationPage() {
  return (
    <main className="min-h-screen bg-[var(--background)] font-sans py-8 sm:py-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
            Spectrum Cosmo · Malawi Dispatch
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
            Shipping Information
          </h1>
          <p className="text-sm sm:text-base text-[var(--foreground-muted)]">
            We primarily operate across Malawi with stock availability in <strong>Lilongwe</strong> and{' '}
            <strong>Blantyre</strong>.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <Truck size={20} className="text-[var(--primary)] shrink-0" />
              <h2 className="text-lg font-bold text-[var(--foreground)]">A. Courier Delivery</h2>
            </div>
            <p className="text-sm text-[var(--foreground-muted)]">
              We primarily ship inter-city and nationwide orders via <strong>Speed</strong> (most
              frequently used) and <strong>Cts</strong>.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--foreground-muted)]">
              <li>Courier charges are generally paid by the customer unless otherwise agreed.</li>
              <li>Fees and timelines depend on destination, parcel weight/size, and courier.</li>
              <li>Provide accurate contact details and delivery instructions.</li>
              <li>Dispatch or tracking details are shared where available after handover.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <Bike size={20} className="text-[var(--primary)] shrink-0" />
              <h2 className="text-lg font-bold text-[var(--foreground)]">
                B. Motorcycle / Bike Delivery
              </h2>
            </div>
            <p className="text-sm text-[var(--foreground-muted)]">
              Door-to-door motorcycle delivery can be arranged for local drop-offs.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--foreground-muted)]">
              <li>Delivery charges are entirely the customer&apos;s responsibility.</li>
              <li>
                Rates are <strong>not fixed</strong>; they depend on distance, route, and practical
                conditions.
              </li>
              <li>
                We may recommend a familiar rider, and you can confirm the fee before dispatch.
              </li>
            </ul>
          </section>
        </div>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock size={20} className="text-[var(--primary)] shrink-0" />
            <h2 className="text-xl font-bold text-[var(--foreground)]">
              C. Order Processing &amp; Delivery Expectations
            </h2>
          </div>
          <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--foreground-muted)]">
            <li>Orders must be confirmed and prepared before dispatch.</li>
            <li>Order processing time and transit/delivery time are separate stages.</li>
            <li>Customised or made-to-order merchandise may require extra production time.</li>
            <li>
              Courier delays, transport disruptions, or events outside our control can affect arrival.
            </li>
            <li>Ensure someone is available at the drop-off point to receive the parcel.</li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/account/tracking"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-white"
            >
              <PackageCheck size={16} /> Track an Order
            </Link>
            <a
              href="mailto:spectrumcosmo01@gmail.com"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)]"
            >
              <Mail size={16} /> Email Support
            </a>
            <Link
              href="/returns-and-exchanges"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)]"
            >
              Returns &amp; Exchanges
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
