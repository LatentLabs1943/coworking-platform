import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Explore } from './components/Explore';
import type { Resource, Space } from './types';

const space = (pid: string, name: string): Space => ({
  pid, name, location: 'Addis Ababa', description: 'Demo space', status: 'active',
  opening_hours: {}, email: null, phone: null, website: null, can_manage: false,
  manager_pid: null, amenities: [], resources: [{
    pid: `${pid}-desk`, name: 'Window desk', type: 'desk', desk_type: 'hot_desk',
    space_pid: pid, space_name: name, hourly_rate: '120.00', status: 'available',
    capacity: 1, equipment: [],
  } satisfies Resource],
});

const spaces = [space('highland', 'Highland House'), space('workshop', 'The Workshop')];

function renderExplore() {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: spaces, current_page: 1, last_page: 1 }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
  render(<Explore demo onBook={vi.fn()} onDetails={vi.fn()} />);
}

it('names each space article for screen-reader landmark navigation', async () => {
  renderExplore();
  expect(await screen.findByRole('article', { name: 'Highland House' })).toBeVisible();
  expect(screen.getByRole('article', { name: 'The Workshop' })).toBeVisible();
});
