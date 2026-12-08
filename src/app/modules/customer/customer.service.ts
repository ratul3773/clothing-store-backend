import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { buildPaginationMeta, getPagination } from "../../../utils/pagination";
import type { CustomerQuery } from "./customer.validation";

export type RankedCustomer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  spend: string;
  orderCount: number;
  lastDeliveredAt: string | null;
};

export const listCustomers = async (query: CustomerQuery) => {
  const { page, limit, skip } = getPagination(query);
  const order = {
    spend: Prisma.sql`spend DESC, id ASC`,
    orders: Prisma.sql`"orderCount" DESC, id ASC`,
    recent: Prisma.sql`"lastDeliveredAt" DESC NULLS LAST, id ASC`,
  }[query.sort];
  const conditions: Prisma.Sql[] = [];
  if (query.minSpend !== undefined)
    conditions.push(Prisma.sql`spend >= ${BigInt(query.minSpend)}`);
  if (query.maxSpend !== undefined)
    conditions.push(Prisma.sql`spend <= ${BigInt(query.maxSpend)}`);
  if (query.minOrders !== undefined)
    conditions.push(Prisma.sql`"orderCount" >= ${query.minOrders}`);
  if (query.maxOrders !== undefined)
    conditions.push(Prisma.sql`"orderCount" <= ${query.maxOrders}`);
  // One statement keeps the filtered count and page on the same database snapshot.
  const [result] = await prisma.$queryRaw<
    { total: number; data: RankedCustomer[] }[]
  >(Prisma.sql`
    WITH activity AS (
      SELECT "customerId", SUM(subtotal::bigint - discount)::bigint AS spend,
        COUNT(*)::int AS "orderCount", MAX("deliveredAt") AS "lastDeliveredAt"
      FROM orders WHERE status = 'DELIVERED' AND "customerId" IS NOT NULL
        ${query.from ? Prisma.sql`AND "deliveredAt" >= ${query.from}` : Prisma.empty}
        ${query.to ? Prisma.sql`AND "deliveredAt" < ${query.to}` : Prisma.empty}
      GROUP BY "customerId"
    ), eligible AS (
      SELECT c.id, c."userId", COALESCE(a.spend, 0)::bigint AS spend,
        COALESCE(a."orderCount", 0)::int AS "orderCount", a."lastDeliveredAt"
      FROM customers c JOIN "user" u ON u.id = c."userId"
      LEFT JOIN activity a ON a."customerId" = c.id
      WHERE c."deletedAt" IS NULL AND c."anonymizedAt" IS NULL
        AND u.role = 'customer' AND u."emailVerified" = true
        AND u."isDeleted" = false AND u."deletedAt" IS NULL
        ${
          query.q
            ? Prisma.sql`AND (strpos(lower(u.name), lower(${query.q})) > 0
          OR strpos(lower(u.email), lower(${query.q})) > 0
          OR strpos(regexp_replace(COALESCE(u.phone, ''), '[[:space:]()-]', '', 'g'), ${query.q.replace(/[\s()-]/g, "") || query.q}) > 0)`
            : Prisma.empty
        }
    ), filtered AS (
      SELECT * FROM eligible ${conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}` : Prisma.empty}
    ), selected AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY ${order}) AS position
      FROM filtered ORDER BY ${order} LIMIT ${limit} OFFSET ${skip}
    ), page AS (
      SELECT s.id, u.name, u.email, u.phone, s.spend::text AS spend,
        s."orderCount", to_char(s."lastDeliveredAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "lastDeliveredAt", s.position
      FROM selected s JOIN "user" u ON u.id = s."userId"
    ) SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
      COALESCE((SELECT jsonb_agg(to_jsonb(page) - 'position' ORDER BY position) FROM page), '[]'::jsonb) AS data
  `);
  return {
    data: result!.data,
    meta: buildPaginationMeta(result!.total, page, limit),
  };
};

export const CustomerService = { list: listCustomers };
