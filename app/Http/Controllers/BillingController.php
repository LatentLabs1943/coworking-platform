<?php
namespace App\Http\Controllers;
use App\Models\{Booking, Desk, MeetingRoom, PaymentOrder, SoftwareSubscription};
use App\Services\{Access, PolarSandbox, SoftwareBilling, TelebirrReceipt};
use Illuminate\Http\Request;

class BillingController extends Controller
{
    public function show(Request $request, PaymentController $payments)
    {
        $user = $request->user();
        return response()->json(['plan'=>'Studio Plus','local_amount'=>number_format(config('billing.software_etb_minor') / 100,2,'.',''),
            'global_amount'=>number_format(config('billing.software_usd_minor') / 100,2,'.',''),
            'local_enabled'=>TelebirrReceipt::enabled(),'global_enabled'=>PolarSandbox::enabled() && PolarSandbox::uuid(config('billing.polar_subscription_product_id')),
            'active'=>SoftwareBilling::active($user),'demo'=>true,
            'subscriptions'=>SoftwareSubscription::where('user_id',$user->id)->get()->map(fn ($s) => [
                'id'=>$s->id,'provider'=>$s->provider,'status'=>$s->status,'current_period_end'=>$s->current_period_end?->toIso8601String(),'cancel_at_period_end'=>$s->cancel_at_period_end]),
            'invoices'=>PaymentOrder::where('user_id',$user->id)->where('purpose','software_subscription')->latest('id')->limit(12)->get()->map(fn ($o) => $payments->present($o)),
        ])->header('Cache-Control','no-store, private');
    }
    public function invoice(Request $request, PolarSandbox $polar, PaymentController $payments)
    {
        $data = $request->validate(['method'=>['required','in:local,global'],'consent'=>['required','accepted']]);
        $order = SoftwareBilling::open($request->user(),$data['method'] === 'local' ? 'telebirr':'polar');
        if ($order->provider === 'polar') $order = $polar->checkout($order);
        return response()->json($payments->present($order))->header('Cache-Control','no-store, private');
    }
    public function portal(Request $request, PolarSandbox $polar)
    {
        return response()->json(['url'=>$polar->portal($request->user())])->header('Cache-Control','no-store, private');
    }
    private function scoped(Request $request)
    {
        $user = $request->user(); SoftwareBilling::operator($user);
        abort_unless(SoftwareBilling::active($user),402,'An active Studio Plus software plan is required for reports.');
        $query = Booking::query();
        if (!Access::admin($user)) $query->whereHasMorph('bookable',[Desk::class,MeetingRoom::class],fn ($resource) => $resource->whereHas('space',fn ($space) => $space->where('manager_id',$user->id)));
        return $query;
    }
    public function insights(Request $request)
    {
        $query = $this->scoped($request);
        $ids = (clone $query)->select('bookings.id');
        $receipts = PaymentOrder::whereIn('booking_id',$ids)->where('status','paid');
        $quoted = (clone $query)->where('status','confirmed')->get(['total_amount'])->sum(fn ($b) => TelebirrReceipt::minor($b->total_amount) ?? 0);
        return response()->json(['reservations'=>(clone $query)->count(),'confirmed'=>(clone $query)->where('status','confirmed')->count(),
            'quoted_etb_minor'=>$quoted,'verified_etb_minor'=>(int) (clone $receipts)->where('currency','ETB')->sum('amount_minor'),
            'verified_usd_minor'=>(int) (clone $receipts)->where('currency','USD')->sum('amount_minor'),
            'note'=>'Quotes are not revenue. Receipt totals are separate by currency; cancellations and refunds require reconciliation.',
        ])->header('Cache-Control','no-store, private');
    }
    public function export(Request $request)
    {
        $rows = $this->scoped($request)->with(['bookable.space','paymentOrder'])->orderByDesc('start_datetime')->limit(1000)->get();
        return response()->streamDownload(function () use ($rows) {
            $stream = fopen('php://output','w');
            fputcsv($stream,['Reference','Space','Resource','Starts UTC','Ends UTC','Reservation status','Quoted ETB','Payment status','Payment currency','Payment amount'],',','"','');
            foreach ($rows as $b) {
                $cells = [$b->booking_reference,$b->bookable->space->name,$b->bookable->name,$b->start_datetime->toIso8601String(),$b->end_datetime->toIso8601String(),$b->status->value,$b->total_amount,
                    $b->paymentOrder?->status ?? 'untracked',$b->paymentOrder?->currency ?? '',$b->paymentOrder ? number_format($b->paymentOrder->amount_minor / 100,2,'.',''):''];
                $cells = array_map(fn ($value) => preg_match('/^\s*[=+@-]/u',(string) $value) ? "'".$value : $value,$cells);
                fputcsv($stream,$cells,',','"','');
            }
            fclose($stream);
        },'coworking-reservations.csv',['Content-Type'=>'text/csv; charset=UTF-8','Cache-Control'=>'no-store, private','X-Content-Type-Options'=>'nosniff']);
    }
}
