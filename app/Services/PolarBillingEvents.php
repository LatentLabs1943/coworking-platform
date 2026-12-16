<?php
namespace App\Services;
use App\Models\{PaymentOrder, SoftwareSubscription, User};
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class PolarBillingEvents
{
    public function __construct(private PolarSandbox $polar) {}
    private function date(mixed $value): CarbonImmutable
    {
        abort_unless(is_string($value) && preg_match('/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/D',$value),503,'Provider timestamps could not be verified.');
        try { return CarbonImmutable::parse($value); } catch (\Throwable) { abort(503,'Provider timestamps could not be verified.'); }
    }
    private function owner(array $data): ?User
    {
        abort_unless(($data['customer']['organization_id'] ?? null) === config('billing.polar_organization_id'),400,'Unexpected sandbox organization.');
        $external = $data['customer']['external_id'] ?? null;
        return is_string($external) ? User::where('pid',$external)->first() : null;
    }
    private function matchedSubscription(array $data, User $user, ?PaymentOrder $order): void
    {
        abort_unless(PolarSandbox::uuid($data['id'] ?? null) && ($data['customer']['external_id'] ?? null) === $user->pid
            && ($data['customer']['organization_id'] ?? null) === config('billing.polar_organization_id')
            && ($data['currency'] ?? null) === 'usd' && ($data['amount'] ?? null) === (int) config('billing.software_usd_minor')
            && ($data['recurring_interval'] ?? null) === 'month' && ($data['recurring_interval_count'] ?? null) === 1,503,'Subscription state could not be verified.');
        $expectedProduct = $order?->product_id ?: config('billing.polar_subscription_product_id');
        abort_unless(($data['product_id'] ?? null) === $expectedProduct,503,'Subscription product could not be verified.');
    }
    public function apply(string $eventId, string $type, string $hash, string $id): void
    {
        $isOrder = in_array($type,['order.paid','order.refunded'],true);
        $data = $this->polar->get(($isOrder ? 'orders/':'subscriptions/').$id);
        abort_unless(($data['id'] ?? null) === $id,503,'Provider identity mismatch.');
        $user = $this->owner($data);
        if (!$user) { $this->remember($eventId,$type,$hash); return; }
        $checkoutId = $data['checkout_id'] ?? null;
        $order = PolarSandbox::uuid($checkoutId) ? PaymentOrder::where('checkout_id',$checkoutId)->first() : null;
        if (!$order && is_string($data['metadata']['coworking_order'] ?? null)) $order = PaymentOrder::where('pid',$data['metadata']['coworking_order'])->first();
        $remoteSubscriptionId = $isOrder ? ($data['subscription_id'] ?? null) : $id;
        $subscription = PolarSandbox::uuid($remoteSubscriptionId) ? SoftwareSubscription::where('provider','polar')->where('provider_id',$remoteSubscriptionId)->first() : null;
        if (!$order && $subscription) {
            abort_unless($subscription->user_id === $user->id,400,'Subscription owner mismatch.');
            $order = PaymentOrder::find($subscription->origin_order_id);
        }
        abort_unless($order && $order->provider === 'polar' && $order->user_id === $user->id,503,'The checkout record is not available yet.');
        abort_unless(($data['product_id'] ?? null) === $order->product_id && ($data['currency'] ?? null) === 'usd',503,'Invoice product or currency mismatch.');
        $software = $order->purpose === 'software_subscription';
        $state = null;
        if ($software) {
            abort_unless(PolarSandbox::uuid($remoteSubscriptionId),503,'Subscription identity missing.');
            $state = $isOrder ? $this->polar->get('subscriptions/'.$remoteSubscriptionId) : $data;
            $this->matchedSubscription($state,$user,$order);
        } else abort_unless($isOrder && config('billing.polar_reservations_approved'),503,'Reservation payment eligibility must be confirmed.');
        if ($isOrder) {
            abort_unless(($data['paid'] ?? null) === true && in_array($data['status'] ?? null,['paid','partially_refunded','refunded'],true)
                && ($data['net_amount'] ?? null) === $order->amount_minor && ($data['discount_amount'] ?? null) === 0
                && is_int($data['refunded_amount'] ?? null) && $data['refunded_amount'] >= 0,503,'Paid invoice state could not be verified.');
        }
        DB::transaction(function () use ($eventId,$type,$hash,$id,$data,$user,$order,$state,$software,$isOrder,$remoteSubscriptionId) {
            DB::table('users')->where('id',$user->id)->update(['name'=>DB::raw('name')]);
            $existing = DB::table('billing_webhook_receipts')->where('event_id',$eventId)->first();
            if ($existing) { abort_unless(hash_equals($existing->payload_hash,$hash),400,'Webhook identity collision.'); return; }
            $invoice = PaymentOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if (!$invoice->checkout_id && PolarSandbox::uuid($data['checkout_id'] ?? null)) $invoice->update(['checkout_id'=>$data['checkout_id']]);
            if ($software) {
                $membership = SoftwareSubscription::firstOrCreate(['provider'=>'polar','provider_id'=>$remoteSubscriptionId],['user_id'=>$user->id,'origin_order_id'=>$order->id]);
                abort_unless($membership->user_id === $user->id && $membership->origin_order_id === $order->id,400,'Subscription owner or original invoice mismatch.');
                // An unmodified Polar subscription has a null modified_at.
                $modified = $this->date($state['modified_at'] ?? $state['created_at'] ?? null);
                $end = $this->date($state['current_period_end'] ?? null);
                $start = $this->date($state['current_period_start'] ?? null);
                abort_unless($start->lt($end) && $start->lte(now()->addMinutes(5)) && $modified->lte(now()->addMinutes(5)) && $end->lte($start->addMonthNoOverflow()->addDays(2)),503,'Subscription period could not be verified.');
                if (!$membership->provider_modified_at || $modified->gte($membership->provider_modified_at)) {
                    $status = $state['status'] ?? 'unknown';
                    abort_unless(in_array($status,['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused','trial_ended'],true),503,'Unknown subscription status.');
                    $membership->fill(['provider_id'=>$remoteSubscriptionId,'customer_id'=>$state['customer_id'] ?? null,
                        'status'=>$status,'current_period_end'=>$end,'provider_modified_at'=>$modified,
                        'cancel_at_period_end'=>($state['cancel_at_period_end'] ?? false) === true]);
                }
                if ($isOrder) {
                    $created = $this->date($data['created_at'] ?? null);
                    abort_unless($created->lte(now()->addMinutes(5)),503,'Invoice date could not be verified.');
                    if (!$membership->last_paid_order_created_at || $created->gte($membership->last_paid_order_created_at)) {
                        $membership->last_paid_order_id = $id; $membership->last_paid_order_created_at = $created;
                        $membership->refunded_order_id = $data['refunded_amount'] > 0 ? $id : null;
                    }
                    if ($invoice->provider_order_id && $invoice->provider_order_id !== $id) {
                        $invoice = PaymentOrder::firstOrCreate(['provider_order_id'=>$id],[
                            'user_id'=>$user->id,'purpose'=>'software_subscription','provider'=>'polar','currency'=>'USD',
                            'amount_minor'=>$order->amount_minor,'product_id'=>$order->product_id,'cycle_key'=>'polar-invoice:'.$id,
                        ]);
                    }
                    $invoice->update(['provider_order_id'=>$id,'status'=>$data['refunded_amount'] > 0 ? ($data['refunded_amount'] >= $invoice->amount_minor ? 'refunded':'refund_review') : 'paid',
                        'paid_at'=>$invoice->paid_at ?? now(),'access_until'=>$end,'checkout_state'=>'complete']);
                }
                // Subscription.active alone never grants an unpaid initial invoice. Refunds stay sticky until a newer paid invoice.
                if ($membership->status === 'active' && (!$membership->last_paid_order_id || $membership->refunded_order_id
                    || !$membership->last_paid_order_created_at || $membership->last_paid_order_created_at->lt($start->subMinutes(5)))) {
                    $membership->status = $membership->refunded_order_id ? 'refund_review':'awaiting_paid_invoice';
                }
                $membership->save();
            } else {
                $booking = $invoice->booking;
                abort_unless($booking,503,'Reservation record missing.');
                $asset = $booking->bookable;
                DB::table($asset->getTable())->where('id',$asset->id)->update(['name'=>DB::raw('name')]);
                $booking->refresh();
                $refunded = $data['refunded_amount'];
                $status = $refunded > 0 ? ($refunded >= $invoice->amount_minor ? 'refunded':'refund_review') :
                    ($booking->status->value === 'confirmed' && $booking->start_datetime->isFuture() ? 'paid':'review');
                $invoice->update(['provider_order_id'=>$id,'status'=>$status,'paid_at'=>$invoice->paid_at ?? now(),'checkout_state'=>'complete']);
            }
            $this->remember($eventId,$type,$hash);
        },5);
    }
    private function remember(string $id,string $type,string $hash): void
    {
        DB::table('billing_webhook_receipts')->insert(['event_id'=>$id,'event_type'=>$type,'payload_hash'=>$hash,'created_at'=>now(),'updated_at'=>now()]);
    }
}
