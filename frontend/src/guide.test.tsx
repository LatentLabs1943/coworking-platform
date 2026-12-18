import {render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {it,expect,vi} from 'vitest';
import {SpaceGuide} from './components/SpaceGuide';
const member={pid:'member',name:'Demo',email:'member@example.test',role:'member' as const};
const source={id:'policy:calendar',title:'Calendar copies',text:'Calendar copies do not sync later cancellations.',space_pid:null};
const meta={enabled:true,remaining:4,model:'gemini-3.5-flash-lite',sources:[source],catalog_limited:false,draft_spaces:[]};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});

it('requires sign in and never calls the AI for a guest',()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const login=vi.fn();render(<SpaceGuide user={null} onLogin={login} onExplore={vi.fn()}/>);
 expect(screen.getByRole('button',{name:'Sign in'})).toBeVisible();expect(fetcher).not.toHaveBeenCalled();
});
it('keeps published facts available while AI is disabled without a provider request',async()=>{
 const fetcher=vi.fn(async()=>response({...meta,enabled:false}));vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<SpaceGuide user={member} onLogin={vi.fn()} onExplore={vi.fn()}/>);
 await user.click(await screen.findByText('Calendar copies'));expect(screen.getByText(source.text)).toBeVisible();
 expect(screen.getByRole('button',{name:'Find source cards'})).toBeDisabled();expect(fetcher).toHaveBeenCalledTimes(1);
});
it('only sends a question after consent and displays source cards rather than invented prose',async()=>{
 let remaining=4;const fetcher=vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/api/ai')return response({...meta,remaining});
  expect(path).toBe('/api/ai/guide');expect(JSON.parse(String(init?.body))).toEqual({question:'How do calendars work?',consent:true});
  remaining=3;return response({sources:[source],remaining:3,generated_at:'2026-12-17T07:00:00Z'});
 });vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<SpaceGuide user={member} onLogin={vi.fn()} onExplore={vi.fn()}/>);
 await screen.findByText('What do you have in mind?');await user.type(screen.getByLabelText('Your question'),'How do calendars work?');
 expect(screen.getByRole('button',{name:'Find source cards'})).toBeDisabled();await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Find source cards'}));
 expect(await screen.findByText('AI-selected published sources')).toBeVisible();expect(screen.getByText('3 free attempts left today for your account or the shared demo. Failures also count; short pauses may apply.')).toBeVisible();
 await user.type(screen.getByLabelText('Your question'),' Please');expect(screen.queryByText('AI-selected published sources')).not.toBeInTheDocument();
});
it('shows an honest no-source result and keeps provider failures visible',async()=>{
 let fail=false;vi.stubGlobal('fetch',vi.fn(async(path:string)=>path==='/api/ai'?response(meta):fail?response({message:'Free allowance unavailable'},429):response({sources:[],remaining:3,generated_at:'now'})));
 const user=userEvent.setup();render(<SpaceGuide user={member} onLogin={vi.fn()} onExplore={vi.fn()}/>);await screen.findByText('What do you have in mind?');
 await user.type(screen.getByLabelText('Your question'),'Unknown facilities?');await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Find source cards'}));
 expect(await screen.findByText(/No supporting source was selected/)).toBeVisible();fail=true;await user.click(screen.getByRole('button',{name:'Find source cards'}));expect(await screen.findByText('Free allowance unavailable')).toBeVisible();expect(screen.queryByText('AI-selected published sources')).not.toBeInTheDocument();
});
it('operator drafts require consent and reviewed copy never publishes the listing',async()=>{
 const fetcher=vi.fn(async(path:string,init?:RequestInit)=>{
  if(path==='/api/ai')return response({...meta,draft_spaces:[{pid:'space',name:'The Workshop'}]});
  expect(path).toBe('/api/ai/spaces/space/draft');expect(JSON.parse(String(init?.body))).toEqual({tone:'calm',consent:true});
  return response({headline:'A focused studio',body:'A neighborhood studio for focused work and conversations.',review_required:true,sources:[source],remaining:3});
 });vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();const copy=vi.spyOn(navigator.clipboard,'writeText').mockResolvedValue();
 render(<SpaceGuide user={{...member,role:'space_manager'}} onLogin={vi.fn()} onExplore={vi.fn()}/>);await screen.findByText('A draft for The Workshop.');
 expect(screen.getByRole('button',{name:'Generate listing draft'})).toBeDisabled();await user.click(screen.getByLabelText(/Send this published listing/));await user.click(screen.getByRole('button',{name:'Generate listing draft'}));
 expect(await screen.findByText('Unpublished AI draft · human review required')).toBeVisible();const button=screen.getByRole('button',{name:'Copy reviewed draft'});expect(button).toBeDisabled();
 await user.click(screen.getByLabelText(/I checked this wording/));await user.type(screen.getByLabelText('Draft description'),' Edited.');expect(button).toBeDisabled();
 await user.click(screen.getByLabelText(/I checked this wording/));await user.click(button);await waitFor(()=>expect(copy).toHaveBeenCalledTimes(1));
 expect(fetcher.mock.calls.filter(([path])=>path!=='/api/ai')).toHaveLength(1);
 expect(screen.getByText(/Reviewed draft copied/)).toBeVisible();
});
