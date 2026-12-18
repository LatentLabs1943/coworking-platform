<?php
namespace App\Http\Controllers;

use App\Models\{Booking, PaymentOrder};
use App\Services\{TelebirrReceipt, AvailabilityService, SoftwareBilling, PolarSandbox};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB, RateLimiter};
use Illuminate\Database\UniqueConstraintViolationException;

class PaymentController extends Controller
{
    private function owned(Request $request, string $pid): Booking
    {
        $booking = Booking::where('pid', $pid)->firstOrFail();
        abort_unless($booking->user_id === $request->user()->id, 403);
        return $booking;
    }
    public function show(Request $request, string $pid)
    {
        $booking = $this->owned($request, $pid);
        $order = PaymentOrder::where('booking_id', $booking->id)->first();
        return response()->json(['local_enabled' => TelebirrReceipt::enabled(), 'global_enabled' => PolarSandbox::reservationsEnabled(),
            'global_note' => PolarSandbox::reservationsEnabled() ? 'Polar sandbox only. Use test card details; no real charge.' : 'USD Polar sandbox checkout is not available yet.',
            'usd_amount'=>PolarSandbox::reservationAmount($booking) / 100,
            'order' => $order ? $this->present($order) : null])->header('Cache-Control', 'no-store, private');
    }
    public function open(Request $request, string $pid)
    {
        $booking = $this->owned($request, $pid);
        $request->validate(['method'=>['sometimes','in:local,global']]);
        if ($request->input('method') === 'global') {
            $order = app(PolarSandbox::class)->reservation($booking);
            return response()->json($this->present($order))->header('Cache-Control','no-store, private');
        }
        abort_unless(TelebirrReceipt::enabled(), 503, 'Local receipt verification is not configured. Do not send money.');
        $order = DB::transaction(function () use ($booking) {
            // Same resource lock as cancellation, including SQLite's first-write lock.
            $asset = $booking->bookable;
            DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
            $booking->refresh();
            abort_unless($booking->status->value === 'confirmed' && $booking->start_datetime->isFuture(), 409, 'Only future confirmed reservations can be paid.');
            $amount = TelebirrReceipt::minor($booking->total_amount);
            abort_unless($amount !== null && $amount > 0, 409, 'This reservation does not have a payable amount.');
            $order = PaymentOrder::firstOrCreate(['booking_id' => $booking->id], [
                'user_id' => $booking->user_id, 'amount_minor' => $amount, 'currency' => 'ETB',
                'receiver_number' => config('payments.receiver_number'), 'receiver_name' => config('payments.receiver_name'),
            ]);
            abort_unless($order->provider === 'telebirr',409,'This invoice already uses Global/USD. Its payment method cannot be switched.');
            return $order;
        }, 5);
        return response()->json($this->present($order))->header('Cache-Control', 'no-store, private');
    }
    public function verify(Request $request, string $pid, TelebirrReceipt $verifier)
    {
        $order = PaymentOrder::where('pid', $pid)->firstOrFail();
        abort_unless($order->user_id === $request->user()->id, 403);
        abort_unless($order->provider === 'telebirr' && $order->currency === 'ETB',409,'This order requires its original payment method.');
        $input = $request->validate(['reference' => ['required', 'string', 'regex:/^[A-Za-z0-9]{8,14}$/D'], 'consent' => ['required', 'accepted']]);
        $reference = strtoupper($input['reference']);
        if ($order->status === 'paid') {
            abort_unless($order->verified_reference === $reference, 409, 'This order is already paid.');
            return response()->json($this->present($order));
        }
        abort_unless(TelebirrReceipt::enabled(), 503, 'Receipt verification is unavailable. Do not send money.');
        $booking = $order->booking;
        if ($order->purpose === 'software_subscription') SoftwareBilling::operator($request->user());
        else abort_unless($booking && $booking->status->value === 'confirmed' && $booking->start_datetime->isFuture(), 409, 'This reservation is no longer payable.');
        abort_if(PaymentOrder::where('verified_reference', $reference)->exists(), 409, 'This transaction has already paid an order.');
        // Conservative local ceilings count all attempts, not just successful checks.
        // They supplement the provider Free plan's hard cap; no paid overages enabled.
        $month = 'links-month:'.now(AvailabilityService::ZONE)->format('Y-m');
        $userDay = 'links-user:'.$request->user()->id.':'.now(AvailabilityService::ZONE)->format('Y-m-d');
        abort_if(RateLimiter::tooManyAttempts($month, 180) || RateLimiter::tooManyAttempts($userDay, 3), 429, 'Receipt verification allowance reached. Contact the studio.');
        RateLimiter::hit($month, 32 * 86400); RateLimiter::hit($userDay, 86400);
        $outcome = $verifier->verify($order, $reference); // No database lock held during network I/O.
        if ($outcome !== 'verified') {
            $messages = ['pending' => 'The receipt is still being checked. Retry in a few seconds.',
                'unavailable' => 'The receipt service is unavailable or its allowance is exhausted. Retry later.',
                'review' => 'The receipt could not establish an exact, recent payment to this receiver. Contact the studio.'];
            return response()->json(['status' => $outcome, 'message' => $messages[$outcome]], $outcome === 'pending' ? 202 : ($outcome === 'unavailable' ? 503 : 422));
        }
        try {
            $order = DB::transaction(function () use ($order, $booking, $reference) {
                if ($booking) {
                    $asset = $booking->bookable;
                    DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
                    $booking->refresh();
                } else DB::table('users')->where('id',$order->user_id)->update(['name'=>DB::raw('name')]);
                $order = PaymentOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
                if ($order->status === 'paid') {
                    abort_unless($order->verified_reference === $reference, 409, 'This order is already paid.');
                    return $order;
                }
                abort_unless($order->provider === 'telebirr' && $order->currency === 'ETB',409,'This invoice changed during verification.');
                if ($booking) abort_unless($booking->status->value === 'confirmed' && $booking->start_datetime->isFuture(), 409, 'This reservation changed during verification. Contact the studio about the transfer.');
                else SoftwareBilling::operator(\App\Models\User::findOrFail($order->user_id));
                $order->update(['status' => 'paid', 'verified_reference' => $reference, 'paid_at' => now()]);
                if ($order->purpose === 'software_subscription') SoftwareBilling::grantLocal($order);
                return $order;
            }, 5);
        } catch (UniqueConstraintViolationException) { abort(409, 'This transaction has already paid an order.'); }
        return response()->json($this->present($order))->header('Cache-Control', 'no-store, private');
    }
    public function present(PaymentOrder $order): array
    {
        return ['pid' => $order->pid, 'status' => $order->status, 'amount' => number_format($order->amount_minor / 100, 2, '.', ''),
            'currency' => $order->currency, 'receiver_number' => $order->receiver_number, 'receiver_name' => $order->receiver_name,
            'paid_at' => $order->paid_at?->toIso8601String(), 'demo' => (bool) config('app.demo_catalog'),
            'provider'=>$order->provider,'purpose'=>$order->purpose,'checkout_state'=>$order->checkout_state,
            'checkout_url'=>$order->checkout_url,'checkout_expires_at'=>$order->checkout_expires_at?->toIso8601String(),
            'access_until'=>$order->access_until?->toIso8601String()];
    }
}
