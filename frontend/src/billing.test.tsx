import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Billing } from './components/Billing';
import { InvoicePanel } from './components/InvoicePanel';
import type { PaymentOrder } from './components/InvoicePanel';
const manager={pid:'manager',name:'Hana',email:'manager@example.test',role:'space_manager' as const};
const base={local_amount:'900.00',global_amount:'9.00',local_enabled:true,global_enabled:false,active:false,subscriptions:[],invoices:[] as PaymentOrder[]};
const local: PaymentOrder={pid:'invoice',status:'unpaid',amount:'900.00',currency:'ETB',provider:'telebirr',purpose:'software_subscription',receiver_number:'0911000000',receiver_name:'Synthetic Receiver',paid_at:null,demo:true};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});

it('does not grant reports or charge anything just because the checkout return URL is present',async()=>{
  window.history.replaceState({},'', '/billing?checkout_return=1');
  const fetcher=vi.fn(async()=>response(base));vi.stubGlobal('fetch',fetcher);
  render(<Billing user={manager} onLogin={vi.fn()}/>);
  expect(await screen.findByText('No active software plan.')).toBeVisible();
  expect(screen.queryByRole('link',{name:'Download reservations CSV'})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Local · 900.00 ETB / month'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'Global · $9.00 USD / month'})).toBeDisabled();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('local plan uses the shared receiving details and refreshes access only after the server verifies the receipt',async()=>{
  let paid=false;
  const fetcher=vi.fn(async(path:string,init?:RequestInit)=>{
    if(path==='/api/billing')return response(paid?{...base,active:true,invoices:[{...local,status:'paid'}],subscriptions:[{provider:'telebirr',status:'active',current_period_end:'2027-01-16T07:00:00Z',cancel_at_period_end:false}]}:base);
    if(path==='/api/billing/invoices'){expect(JSON.parse(String(init?.body))).toEqual({method:'local',consent:true});return response(local);}
    if(path==='/api/payments/invoice/telebirr'){paid=true;return response({...local,status:'paid',access_until:'2027-01-16T07:00:00Z'});}
    if(path==='/api/billing/insights')return response({reservations:2,confirmed:1,quoted_etb_minor:12000,verified_etb_minor:0,verified_usd_minor:0,note:'Quotes are not revenue.'});
    throw new Error('Unexpected '+path);
  });
  vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<Billing user={manager} onLogin={vi.fn()}/>);
  await screen.findByText('No active software plan.');await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button',{name:'Local · 900.00 ETB / month'}));
  expect(await screen.findByText('Synthetic Receiver')).toBeVisible();
  expect(screen.getByText('No active software plan.')).toBeVisible();
  await user.type(screen.getByLabelText('Telebirr transaction number'),'LOCAL123AB');
  await user.click(screen.getAllByRole('checkbox')[1]);await user.click(screen.getByRole('button',{name:'Verify transaction'}));
  expect(await screen.findByText('Studio Plus is active.')).toBeVisible();
  expect(await screen.findByRole('link',{name:'Download reservations CSV'})).toHaveAttribute('href','/api/billing/export');
  expect(screen.getByText('Manual renewal. No automatic wallet debit.')).toBeVisible();
});

it('global plan produces only a sandbox checkout link and retains unpaid status',async()=>{
  const global={...local,currency:'USD',provider:'polar',amount:'9.00',receiver_name:null,receiver_number:null,checkout_state:'open',checkout_url:'https://sandbox.polar.sh/checkout/synthetic',checkout_expires_at:new Date(Date.now()+600000).toISOString()};
  const fetcher=vi.fn(async(path:string,init?:RequestInit)=>path==='/api/billing'?response({...base,global_enabled:true}):
    (expect(JSON.parse(String(init?.body))).toEqual({method:'global',consent:true}),response(global)));
  vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<Billing user={manager} onLogin={vi.fn()}/>);
  await screen.findByText('No active software plan.');await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Global · $9.00 USD / month'}));
  expect(await screen.findByRole('link',{name:'Continue to Polar sandbox'})).toHaveAttribute('href','https://sandbox.polar.sh/checkout/synthetic');
  expect(screen.getByText('Unpaid')).toBeVisible();expect(screen.queryByLabelText('Telebirr transaction number')).not.toBeInTheDocument();
});

it('expired or unsafe hosted links are not actionable and refunded invoices cannot be paid again',()=>{
  const invoice:PaymentOrder={...local,provider:'polar',currency:'USD',checkout_state:'open',checkout_url:'https://untrusted.test/checkout',checkout_expires_at:new Date(Date.now()+600000).toISOString()};
  const {rerender}=render(<InvoicePanel order={invoice} localEnabled onUpdated={vi.fn()}/>);
  expect(screen.queryByRole('link',{name:'Continue to Polar sandbox'})).not.toBeInTheDocument();
  rerender(<InvoicePanel order={{...invoice,checkout_url:'https://sandbox.polar.sh/checkout/synthetic',checkout_expires_at:'2020-01-01T00:00:00Z'}} localEnabled onUpdated={vi.fn()}/>);
  expect(screen.queryByRole('link',{name:'Continue to Polar sandbox'})).not.toBeInTheDocument();
  rerender(<InvoicePanel order={{...local,status:'refunded'}} localEnabled onUpdated={vi.fn()}/>);
  expect(screen.queryByRole('button',{name:'Verify transaction'})).not.toBeInTheDocument();
  expect(screen.getByText(/Do not make another payment/)).toBeVisible();
});

it('a member can read billing history but cannot see operator purchase controls',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>response(base)));render(<Billing user={{...manager,role:'member'}} onLogin={vi.fn()}/>);
  await screen.findByText('No active software plan.');
  expect(screen.queryByRole('button',{name:'Local · 900.00 ETB / month'})).not.toBeInTheDocument();
  expect(screen.getByText(/New software plans are available to space managers/)).toBeVisible();
});
