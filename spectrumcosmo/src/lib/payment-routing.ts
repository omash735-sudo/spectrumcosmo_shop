import { getDb, queryAsArray, queryOne } from './db';

export type ProviderId = string | number;

export interface PaymentRoute {
  id: ProviderId;
  provider_id: ProviderId;
  provider_name: string;
  provider_type: string;
  provider_category: string;
  sending_country: string;
  sending_currency: string;
  receiving_country: string;
  receiving_currency: string;
  min_amount: number;
  max_amount: number | null;
  fee_percentage: number;
  fee_fixed: number;
  is_active: boolean;
  requires_quote: boolean;
  verification_status: 'unverified' | 'verified' | 'failed';
  provider_config: Record<string, any>;
  display_order: number;
}

export interface AvailableRoute {
  route: PaymentRoute;
  estimated_fee: number;
  estimated_total: number;
  fee_breakdown: {
    percentage: number;
    fixed: number;
    total: number;
  };
}

export class PaymentRouter {
  async getAvailableRoutes(params: {
    country: string;
    currency: string;
    amount: number;
  }): Promise<{ routes: AvailableRoute[]; noRouteMessage?: string }> {
    const routes = await queryAsArray<PaymentRoute>`
      SELECT
        pr.*,
        p.name AS provider_name,
        p.type AS provider_type,
        p.category AS provider_category
      FROM payment_routes pr
      JOIN payment_providers p ON p.id = pr.provider_id
      WHERE
        pr.sending_country = ${params.country}
        AND pr.sending_currency = ${params.currency}
        AND pr.receiving_country = 'MW'
        AND pr.receiving_currency = 'MWK'
        AND pr.is_active = true
        AND pr.verification_status = 'verified'
        AND pr.min_amount <= ${params.amount}
        AND (pr.max_amount IS NULL OR pr.max_amount >= ${params.amount})
        AND p.is_enabled = true
      ORDER BY pr.display_order ASC, pr.fee_percentage ASC
    `;

    if (routes.length === 0) {
      return {
        routes: [],
        noRouteMessage: `No automated payment route available for ${params.country} (${params.currency}).`,
      };
    }

    return {
      routes: routes.map((route) => {
        const percentage = (params.amount * Number(route.fee_percentage || 0)) / 100;
        const fixed = Number(route.fee_fixed || 0);
        const total = percentage + fixed;
        return {
          route,
          estimated_fee: total,
          estimated_total: params.amount + total,
          fee_breakdown: { percentage, fixed, total },
        };
      }),
    };
  }

  async getRouteForProvider(params: {
    providerId: string;
    country: string;
    currency: string;
    amount: number;
  }): Promise<PaymentRoute | null> {
    return queryOne<PaymentRoute>`
      SELECT
        pr.*,
        p.name AS provider_name,
        p.type AS provider_type,
        p.category AS provider_category
      FROM payment_routes pr
      JOIN payment_providers p ON p.id = pr.provider_id
      WHERE
        pr.provider_id::text = ${params.providerId}
        AND pr.sending_country = ${params.country}
        AND pr.sending_currency = ${params.currency}
        AND pr.receiving_country = 'MW'
        AND pr.receiving_currency = 'MWK'
        AND pr.is_active = true
        AND pr.verification_status = 'verified'
        AND pr.min_amount <= ${params.amount}
        AND (pr.max_amount IS NULL OR pr.max_amount >= ${params.amount})
      LIMIT 1
    `;
  }

  async updateRoute(params: {
    routeId: string;
    is_active?: boolean;
    verification_status?: 'unverified' | 'verified' | 'failed';
    fee_percentage?: number;
    fee_fixed?: number;
    min_amount?: number;
    max_amount?: number | null;
    provider_config?: Record<string, any>;
  }): Promise<boolean> {
    const sql = getDb();
    const configJson = params.provider_config !== undefined ? JSON.stringify(params.provider_config) : null;

    const updated = await sql`
      UPDATE payment_routes
      SET
        is_active = COALESCE(${params.is_active ?? null}, is_active),
        verification_status = COALESCE(${params.verification_status ?? null}, verification_status),
        fee_percentage = COALESCE(${params.fee_percentage ?? null}, fee_percentage),
        fee_fixed = COALESCE(${params.fee_fixed ?? null}, fee_fixed),
        min_amount = COALESCE(${params.min_amount ?? null}, min_amount),
        max_amount = ${params.max_amount !== undefined ? params.max_amount : null},
        provider_config = COALESCE(${configJson}::jsonb, provider_config),
        updated_at = NOW()
      WHERE id::text = ${params.routeId}
      RETURNING id
    `;

    return updated.length > 0;
  }
}

export const paymentRouter = new PaymentRouter();
