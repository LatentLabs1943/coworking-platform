import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import axe from 'axe-core';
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

function renderExplore(data = spaces) {
  const onDetails = vi.fn(), onBook = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data, current_page: 1, last_page: 1 }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
  const { container } = render(<main><Explore demo onBook={onBook} onDetails={onDetails} /></main>);
  return { container, onDetails, onBook };
}

it('names each space article for screen-reader landmark navigation', async () => {
  renderExplore();
  expect(await screen.findByRole('article', { name: 'Highland House' })).toBeVisible();
  expect(screen.getByRole('article', { name: 'The Workshop' })).toBeVisible();
});

it('distinguishes the two details actions and opens the selected space', async () => {
  const { onDetails } = renderExplore();
  const button = await screen.findByRole('button', { name: 'Details for The Workshop' });
  expect(screen.getByRole('button', { name: 'Details for Highland House' })).toBeVisible();
  await userEvent.click(button);
  expect(onDetails).toHaveBeenCalledWith(spaces[1]);
});

it('distinguishes resources with the same name at different spaces', async () => {
  const { onBook } = renderExplore();
  const button = await screen.findByRole('button', { name: 'View times for Window desk at The Workshop' });
  expect(screen.getByRole('button', { name: 'View times for Window desk at Highland House' })).toBeVisible();
  await userEvent.click(button);
  expect(onBook).toHaveBeenCalledWith(spaces[1].resources[0]);
});

it('explains a disabled unpriced resource in both its visible and spoken label', async () => {
  const unpriced = space('quiet', 'The Quiet Room');
  unpriced.resources[0].hourly_rate = null;
  renderExplore([unpriced]);
  const button = await screen.findByRole('button', { name: 'Price unavailable for Window desk at The Quiet Room' });
  expect(button).toBeDisabled();
  expect(button).toHaveTextContent('Price unavailable');
});

it('keeps the discovery form and result cards structurally accessible', async () => {
  const { container } = renderExplore();
  await screen.findByRole('article', { name: 'Highland House' });
  // jsdom cannot measure rendered color contrast; a live browser check covers visible colors.
  expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});
