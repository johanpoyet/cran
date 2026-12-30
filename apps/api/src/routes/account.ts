import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import { ErrorSchema } from '../errors';
import { toCsv } from '../export/csv';
import type { SessionVariables } from '../middleware/session';
import type { AccountRepository } from '../repositories/account';

const unauthorized = {
  description: 'No valid session',
  content: { 'application/json': { schema: ErrorSchema } },
};

const exportCsv = createRoute({
  method: 'get',
  path: '/export.csv',
  tags: ['Account'],
  summary: 'Export all the data of the user',
  description:
    'One CSV table (UTF-8, semicolons, decimal commas). The first column gives the kind of each row. Progress photos are not included: they never leave the phone.',
  responses: {
    200: { description: 'The data', content: { 'text/csv': { schema: z.string() } } },
    401: unauthorized,
  },
});

const deleteMe = createRoute({
  method: 'delete',
  path: '/me',
  tags: ['Account'],
  summary: 'Delete the account and all its data',
  description: 'Immediate and final: every session of the user ends.',
  responses: { 204: { description: 'Account deleted' }, 401: unauthorized },
});

export function accountRoutes(accounts: AccountRepository) {
  return new OpenAPIHono<{ Variables: SessionVariables }>()
    .openapi(exportCsv, async (c) => {
      const csv = toCsv(await accounts.exportRows(c.get('user').id));
      return c.text(csv, 200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="cran-export.csv"',
        'cache-control': 'no-store',
      });
    })
    .openapi(deleteMe, async (c) => {
      await accounts.remove(c.get('user').id);
      return c.body(null, 204);
    });
}
