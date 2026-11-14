import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { createAppStore } from '../../app/store';
import { routes } from '../../app/router';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import {
  CustomerServiceFixture,
  threadId,
  initialThread,
} from '../../test/customer-service-fixtures';
import { customerServiceHandlers } from '../../test/customer-service-handlers';
import { orderedMessages, sequenceSchema } from './contracts';

function setup(
  fixture = new CustomerServiceFixture(),
  path = `/support/${threadId}`,
  signedIn = true,
) {
  server.use(...customerServiceHandlers(fixture));
  const store = createAppStore();
  if (signedIn) store.credentials.install(mockTokens());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router, fixture };
}
it('reads persisted support messages and saves a message with customer-only bearer authentication', async () => {
  const { fixture } = setup();
  await screen.findByText('How can we help with your order?');
  await userEvent.type(
    screen.getByLabelText('Your message'),
    'Please check my delivery.',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findByText('Please check my delivery.');
  expect(screen.getByRole('status')).toHaveTextContent('Message saved');
  const request = fixture.requests.find((item) => item.method === 'POST');
  expect(request?.headers.get('authorization')).toBe(
    `Bearer ${mockTokens().data.accessToken}`,
  );
  expect(request?.headers.has('x-order-token')).toBe(false);
  expect(request?.headers.has('x-guest-token')).toBe(false);
});
it('retries a lost send with the identical body/client ID and shows one persisted message', async () => {
  const { fixture } = setup();
  let lost = true;
  server.use(
    http.post('*/api/v1/support/threads/:id/messages', async ({ request }) => {
      const reply = fixture.handle(
        'POST',
        request.url,
        request.headers,
        await request.json(),
      );
      if (lost) {
        lost = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(reply.json, { status: reply.status });
    }),
  );
  await userEvent.type(
    await screen.findByLabelText('Your message'),
    'Delivery question after disconnect',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findByRole('button', { name: 'Retry same message' });
  expect(screen.getByLabelText('Your message')).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same message' }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Your message')).toBeEnabled(),
  );
  expect(
    within(screen.getByRole('list', { name: 'Message history' })).getAllByText(
      'Delivery question after disconnect',
    ),
  ).toHaveLength(1);
  const requests = fixture.requests.filter((item) => item.method === 'POST');
  expect(requests).toHaveLength(2);
  expect(requests[0]?.body).toEqual(requests[1]?.body);
});
it('creates and recovers a conversation using the same client ID after a lost response', async () => {
  const { fixture, router } = setup(new CustomerServiceFixture(), '/support');
  let lost = true;
  server.use(
    http.post('*/api/v1/support/threads', async ({ request }) => {
      const reply = fixture.handle(
        'POST',
        request.url,
        request.headers,
        await request.json(),
      );
      if (lost) {
        lost = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(reply.json, { status: reply.status });
    }),
  );
  await userEvent.type(
    await screen.findByLabelText('Subject'),
    'New order question',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Start conversation' }),
  );
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'Retry same conversation request',
    }),
  );
  await screen.findByRole('region', { name: 'Support conversation' });
  expect(router.state.location.pathname).toBe(
    '/support/aaaaaaaa-aaaa-4aaa-8aaa-000000000099',
  );
  expect(
    fixture.threads.filter((thread) => thread.subject === 'New order question'),
  ).toHaveLength(1);
  const attempts = fixture.requests.filter(
    (request) => request.method === 'POST',
  );
  expect(attempts[0]?.body).toEqual(attempts[1]?.body);
});
it('loads exact uint64 history cursors without precision loss and deduplicates derived pages', async () => {
  const fixture = new CustomerServiceFixture();
  fixture.messages = Array.from({ length: 51 }, (_, index) => ({
    ...fixture.messages[0]!,
    id: String(9007199254740993n + BigInt(index)),
    body: `Synthetic message ${index + 1}`,
  }));
  setup(fixture);
  await screen.findByText('Synthetic message 1');
  await userEvent.click(
    await screen.findByRole('button', { name: 'Load more messages' }),
  );
  await screen.findByText('Synthetic message 51');
  expect(
    fixture.requests.some((request) =>
      request.url.includes('after=9007199254741042'),
    ),
  ).toBe(true);
  const first = fixture.messages[0],
    last = fixture.messages.at(-1);
  expect(
    orderedMessages([
      { items: last && first ? [last, first] : [] },
      { items: first ? [first] : [] },
    ]).map((item) => item.id),
  ).toEqual(['9007199254740993', '9007199254741043']);
});
it('reopens a closed conversation using its current version before allowing new messages', async () => {
  const fixture = new CustomerServiceFixture();
  fixture.threads[0] = { ...initialThread, status: 'closed', version: 4 };
  setup(fixture);
  await screen.findByRole('button', { name: 'Reopen conversation' });
  expect(screen.getByLabelText('Your message')).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Reopen conversation' }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Your message')).toBeEnabled(),
  );
  expect(
    fixture.requests.find((request) => request.method === 'PATCH')?.body,
  ).toEqual({ status: 'open', expectedVersion: 4 });
});
it('rejects HTML-like input and empty messages before contacting the server', async () => {
  const { fixture } = setup();
  await screen.findByLabelText('Your message');
  await userEvent.type(
    screen.getByLabelText('Your message'),
    '<script>bad</script>',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findByText(/Use plain text without/);
  expect(fixture.requests.some((request) => request.method === 'POST')).toBe(
    false,
  );
});
it('offers sign-in to guests without sending a support request', async () => {
  const { fixture } = setup(new CustomerServiceFixture(), '/support', false);
  await screen.findByRole('link', { name: 'Sign in to support' });
  expect(fixture.requests).toHaveLength(0);
});
it('does not expose the shared staff queue through customer support UI', async () => {
  server.use(
    http.get('*/api/v1/me', () => HttpResponse.json(mockUser('administrator'))),
  );
  const { fixture } = setup();
  await screen.findByText(/Staff tools are outside this area/);
  expect(fixture.requests).toHaveLength(0);
});
it('shows owner denial without loading message history', async () => {
  const fixture = new CustomerServiceFixture();
  fixture.threads = [];
  setup(fixture);
  await screen.findByText(
    'This conversation is not available to your account.',
  );
  expect(
    fixture.requests.some((request) => request.url.includes('/messages')),
  ).toBe(false);
});
it('recovers persisted replies on explicit refresh after a disconnected visit', async () => {
  const fixture = new CustomerServiceFixture();
  setup(fixture);
  await screen.findByText('How can we help with your order?');
  fixture.messages.push({
    ...fixture.messages[0]!,
    id: '9007199254740994',
    body: 'A persisted reply while you were away.',
  });
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh messages' }),
  );
  await screen.findByText('A persisted reply while you were away.');
});

it('rejects malformed decimal IDs without throwing or rendering untrusted messages', async () => {
  expect(sequenceSchema.safeParse('not-a-number').success).toBe(false);
  expect(sequenceSchema.safeParse('18446744073709551616').success).toBe(false);
  setup();
  server.use(
    http.get('*/api/v1/support/threads/:id/messages', () =>
      HttpResponse.json({
        data: {
          items: [
            {
              id: 'not-a-number',
              threadId,
              authorId: mockUser().data.id,
              clientId: threadId,
              body: 'Unvalidated content',
            },
          ],
          nextCursor: null,
        },
      }),
    ),
  );
  await screen.findByRole('list', { name: 'Message history' });
  await screen.findByText(/The result could not be confirmed/);
  expect(screen.queryByText('Unvalidated content')).not.toBeInTheDocument();
});
