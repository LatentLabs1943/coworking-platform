import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { FeedbackDialog, FeedbackPanel } from './components/Feedback';
import type { Booking } from './types';
const booking = { pid:'booking', resource:{name:'Window desk',space_name:'Demo studio'} } as Booking;
const response = (body:unknown,status=200) => new Response(status===204?null:JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const item={pid:'feedback',booking_pid:'booking',resource_name:'Window desk',rating:4,comment:'The room was quiet, but the chairs felt uncomfortable.',ai_consent:true,sentiment:null,evidence:null,can_delete:true};
const page={data:[item],current_page:1,last_page:1,ai_enabled:true,remaining:3,summary:{count:1,average_rating:4,sentiment_counts:{positive:0,neutral:0,mixed:0,negative:0}}};
it('saves feedback without opting in or requesting model analysis by default',async()=>{
 const fetcher=vi.fn(async(_path:string,_init?:RequestInit)=>response(item,201));vi.stubGlobal('fetch',fetcher);const saved=vi.fn(),user=userEvent.setup();render(<FeedbackDialog booking={booking} onClose={vi.fn()} onSaved={saved}/>);
 expect(screen.getByRole('checkbox')).not.toBeChecked();await user.type(screen.getByLabelText('Your feedback'),item.comment);await user.click(screen.getByRole('button',{name:'Save feedback'}));
 await waitFor(()=>expect(saved).toHaveBeenCalledOnce());expect(fetcher).toHaveBeenCalledOnce();expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({rating:5,comment:item.comment,ai_consent:false});
});
it('requires a deliberate analysis action and renders exact quotes and uncertainty',async()=>{
 let analyzed=false;const fetcher=vi.fn(async(path:string)=>{if(path.endsWith('/analyze')){analyzed=true;return response({...item,sentiment:'mixed',evidence:['The room was quiet']});}return response(analyzed?{...page,data:[{...item,sentiment:'mixed',evidence:['The room was quiet']}],remaining:2}:page);});
 vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<FeedbackPanel/>);await screen.findByRole('button',{name:'Analyze tone'});expect(fetcher).toHaveBeenCalledTimes(1);
 await user.click(screen.getByRole('button',{name:'Analyze tone'}));expect(await screen.findByText('mixed')).toBeVisible();expect(screen.getByText('“The room was quiet”')).toBeVisible();expect(screen.getByText(/interpretation can still be wrong/)).toBeVisible();
});
it('does not offer analysis without member permission and confirms deletion',async()=>{
 let removed=false;const fetcher=vi.fn(async(_path:string,init?:RequestInit)=>{if(init?.method==='DELETE'){removed=true;return response(null,204);}return response(removed?{...page,data:[]}:{...page,data:[{...item,ai_consent:false}]});});vi.stubGlobal('fetch',fetcher);const user=userEvent.setup();render(<FeedbackPanel/>);
 expect(await screen.findByText('AI analysis not permitted by the member.')).toBeVisible();expect(screen.queryByRole('button',{name:'Analyze tone'})).not.toBeInTheDocument();
 await user.click(screen.getByRole('button',{name:'Delete feedback'}));expect(fetcher).toHaveBeenCalledTimes(1);await user.click(screen.getByRole('button',{name:'Yes, delete feedback'}));expect(await screen.findByText('No feedback yet.')).toBeVisible();
});
