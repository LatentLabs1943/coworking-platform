<?php
namespace App\Services;
use App\Models\{Booking, Desk, PaymentOrder, User};
use Illuminate\Support\Facades\{DB, Http};
use Illuminate\Http\Client\Response;

class PolarSandbox
{
    public static function uuid(mixed $id): bool { return is_string($id) && (bool) preg_match('/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/iD',$id); }
    public static function enabled(): bool
    {
        return config('billing.polar_enabled') && config('billing.polar_token') && config('billing.polar_webhook_secret')
            && self::uuid(config('billing.polar_organization_id'));
    }
    public static function reservationsEnabled(): bool
    {
        return self::enabled() && config('billing.polar_reservations_approved') && self::uuid(config('billing.polar_reservation_product_id'));
    }
    public static function reservationAmount(Booking $booking): int
    {
        $type = $booking->bookable instanceof Desk ? 'desk':'meeting_room';
        $basis = $booking->rate_basis ?: 'hourly';
        $rate = (int) config('billing.reservation_usd_minor.'.$type.'.'.$basis,0);
        $minutes = (int) $booking->start_datetime->diffInMinutes($booking->end_datetime);
        return $basis === 'hourly' ? intdiv($minutes * $rate + 59,60) : $rate;
    }
    public function get(string $path): array
    {
        abort_unless(self::enabled(),503,'Polar sandbox is not configured.');
        // All paths are constructed by this service from validated UUIDs, never client URLs.
        try { $response = $this->client()->get('https://sandbox-api.polar.sh/v1/'.$path); }
        catch (\Throwable) { abort(503,'Polar sandbox is temporarily unavailable.'); }
        abort_unless($response->status() === 200 && is_array($response->json()),503,'Polar sandbox could not confirm its current state.');
        return $response->json();
    }
    private function client()
    {
        return Http::acceptJson()->withToken(config('billing.polar_token'))->withHeaders(['Polar-Version'=>'2026-10'])
            ->connectTimeout(1)->timeout(3)->withoutRedirecting();
    }
    public static function hostedUrl(mixed $url): bool
    {
        if (!is_string($url)) return false;
        $parts = parse_url($url);
        return $parts && ($parts['scheme'] ?? '') === 'https' && ($parts['host'] ?? '') === 'sandbox.polar.sh'
            && !isset($parts['user']) && !isset($parts['pass']) && (!isset($parts['port']) || $parts['port'] === 443)
            && str_starts_with($parts['path'] ?? '', '/checkout/');
    }
    public function reservation(Booking $booking): PaymentOrder
    {
        abort_unless(self::reservationsEnabled(),503,'Global reservation checkout awaits sandbox configuration and rental eligibility confirmation.');
        $order = DB::transaction(function () use ($booking) {
            $asset = $booking->bookable;
            DB::table($asset->getTable())->where('id',$asset->id)->update(['name'=>DB::raw('name')]);
            $booking->refresh();
            abort_unless($booking->status->value === 'confirmed' && $booking->start_datetime->isFuture(),409,'This reservation is no longer payable.');
            $amount = self::reservationAmount($booking);
            abort_unless($amount >= 50 && $amount <= 100000000,409,'A valid USD demonstration price is required.');
            $order = PaymentOrder::firstOrCreate(['booking_id'=>$booking->id],[
                'user_id'=>$booking->user_id,'purpose'=>'reservation','provider'=>'polar','currency'=>'USD','amount_minor'=>$amount,
            ]);
            abort_unless($order->provider === 'polar',409,'This invoice already uses Local/ETB. Its payment method cannot be switched.');
            return $order;
        },5);
        return $this->checkout($order);
    }
    public function portal(User $user): string
    {
        abort_unless(self::enabled(),503,'Polar sandbox is not configured.');
        $subscription = \App\Models\SoftwareSubscription::where('user_id',$user->id)->where('provider','polar')->latest('id')->first();
        abort_unless($subscription && self::uuid($subscription->customer_id),409,'No existing Polar customer is linked to this account.');
        try { $response = $this->client()->post('https://sandbox-api.polar.sh/v1/customer-sessions/', ['external_customer_id'=>$user->pid]); }
        catch (\Throwable) { abort(503,'The sandbox customer portal is unavailable.'); }
        $data = $response->json(); $url = is_array($data) ? ($data['customer_portal_url'] ?? null) : null;
        $parts = is_string($url) ? parse_url($url) : false;
        abort_unless(in_array($response->status(),[200,201],true) && is_array($data) && ($data['customer_id'] ?? null) === $subscription->customer_id
            && $parts && ($parts['scheme'] ?? '') === 'https' && ($parts['host'] ?? '') === 'sandbox.polar.sh'
            && !isset($parts['user']) && !isset($parts['pass']) && (!isset($parts['port']) || $parts['port'] === 443),503,'The sandbox portal response could not be verified.');
        return $url;
    }
    public function checkout(PaymentOrder $order): PaymentOrder
    {
        abort_unless(self::enabled() && $order->provider === 'polar' && $order->currency === 'USD',503,'Polar sandbox is not configured.');
        $productId = config($order->purpose === 'software_subscription' ? 'billing.polar_subscription_product_id':'billing.polar_reservation_product_id');
        abort_unless(self::uuid($productId),503,'A sandbox product must be configured.');
        $order = DB::transaction(function () use ($order,$productId) {
            DB::table('users')->where('id',$order->user_id)->update(['name'=>DB::raw('name')]);
            $fresh = PaymentOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($fresh->checkout_state === 'open' && $fresh->checkout_expires_at?->isFuture()) return $fresh;
            abort_unless($fresh->status === 'unpaid' && in_array($fresh->checkout_state,[null,'failed'],true),409,'This checkout needs reconciliation. Do not start a second payment.');
            $fresh->update(['checkout_state'=>'creating','product_id'=>$productId]);
            return $fresh;
        },5);
        if ($order->checkout_state === 'open') return $order;
        try {
            $product = $this->get('products/'.$productId);
            $recurring = $order->purpose === 'software_subscription';
            abort_unless(($product['id'] ?? null) === $productId && ($product['organization_id'] ?? null) === config('billing.polar_organization_id')
                && ($product['is_archived'] ?? true) === false && ($product['is_recurring'] ?? null) === $recurring
                && (!$recurring || (($product['recurring_interval'] ?? null) === 'month' && ($product['recurring_interval_count'] ?? null) === 1)),503,'The sandbox product does not match this invoice.');
        } catch (\Throwable $error) {
            $order->update(['checkout_state'=>'failed']); throw $error;
        }
        $user = User::findOrFail($order->user_id);
        $returnPath = $order->purpose === 'software_subscription' ? '/billing':'/reservations';
        $payload = ['products'=>[$productId],'currency'=>'usd','allow_discount_codes'=>false,'allow_trial'=>false,
            'external_customer_id'=>$user->pid,'metadata'=>['coworking_order'=>$order->pid],
            'success_url'=>rtrim(config('app.url'),'/').$returnPath.'?checkout_return=1',
            'return_url'=>rtrim(config('app.url'),'/').$returnPath,
            'prices'=>[$productId=>[['amount_type'=>'fixed','price_currency'=>'usd','price_amount'=>$order->amount_minor]]]];
        try { $response = $this->client()->post('https://sandbox-api.polar.sh/v1/checkouts/',$payload); }
        catch (\Throwable) { $order->update(['checkout_state'=>'review']); abort(503,'Checkout creation was interrupted. Contact the studio before retrying.'); }
        if (!in_array($response->status(),[200,201],true)) {
            $order->update(['checkout_state'=>in_array($response->status(),[400,401,403,404,422],true) ? 'failed':'review']);
            abort(503,'Polar sandbox could not create this checkout. No payment is confirmed.');
        }
        $data = $response->json();
        if (!is_array($data) || !self::uuid($data['id'] ?? null) || !self::hostedUrl($data['url'] ?? null)
            || ($data['product_id'] ?? null) !== $productId || ($data['external_customer_id'] ?? null) !== $user->pid
            || ($data['metadata']['coworking_order'] ?? null) !== $order->pid
            || ($data['currency'] ?? null) !== 'usd' || ($data['amount'] ?? null) !== $order->amount_minor
            || ($data['discount_amount'] ?? null) !== 0 || ($data['status'] ?? null) !== 'open') {
            $order->update(['checkout_state'=>'review']); abort(503,'The checkout response could not be verified. Contact the studio.');
        }
        try { $expires = \Carbon\CarbonImmutable::parse($data['expires_at'] ?? 'invalid'); }
        catch (\Throwable) { $order->update(['checkout_state'=>'review']); abort(503,'The checkout expiry could not be verified.'); }
        if (!$expires->isFuture()) { $order->update(['checkout_state'=>'review']); abort(503,'The checkout has expired.'); }
        $completed = DB::transaction(function () use ($order,$data,$expires) {
            $fresh = PaymentOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($fresh->status !== 'unpaid') return $fresh;
            if ($fresh->booking && ($fresh->booking->status->value !== 'confirmed' || !$fresh->booking->start_datetime->isFuture())) {
                $fresh->update(['checkout_id'=>$data['id'],'checkout_state'=>'review']);
                return $fresh;
            }
            $fresh->update(['checkout_id'=>$data['id'],'checkout_url'=>$data['url'],'checkout_expires_at'=>$expires,'checkout_state'=>'open']);
            return $fresh;
        },5);
        abort_if($completed->checkout_state === 'review',409,'The reservation changed while checkout was being created. Contact the studio.');
        return $completed;
    }
}
