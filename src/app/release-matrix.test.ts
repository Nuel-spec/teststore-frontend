import matrix from '../../docs/release/screenshot-matrix.json';
import { matchRoutes } from 'react-router-dom';
import { z } from 'zod';
import { routes } from './router';
const rows = z
  .array(
    z.object({
      reference: z.string(),
      route: z.string(),
      status: z.enum(['adapted', 'limited', 'blocked']),
      contract: z.string(),
      evidence: z.string(),
      notes: z.string(),
    }),
  )
  .parse(matrix);

it('maps every supplied reference to an actual route and explicitly records limits', () => {
  expect(rows).toHaveLength(89);
  expect(new Set(rows.map((r) => r.reference)).size).toBe(89);
  for (const row of rows) {
    const match = matchRoutes(routes, row.route);
    expect(match?.at(-1)?.route.path, row.reference).not.toBe('*');
    expect(match, row.reference).not.toBeNull();
    expect(row.contract).not.toBe('');
    expect(row.evidence).toMatch(/^e2e\/.+\.spec\.ts$/);
    if (row.status === 'blocked')
      expect(row.notes).toMatch(/No |deferred|unavailable/);
  }
});
