<?php
namespace App\Services;
use App\Models\{PaymentOrder, SoftwareSubscription, User};
use Illuminate\Support\Facades\DB;

class SoftwareBilling
{
    public static function operator(User $user): void
    {
        abort_unless(in_array($user->role->value, ['space_manager','admin'], true), 403, 'Software plans are for space operators.');
    }
    public static function active(User $user): bool
    {
        return SoftwareSubscription::where('user_id',$user->id)->where('status','active')->where('current_period_end','>',now())->exists();
    }
    public static function open(User $user, string $provider): PaymentOrder
    {
        self::operator($user);
        abort_unless(in_array($provider,['telebirr','polar'],true),422);
        if ($provider === 'telebirr') abort_unless(TelebirrReceipt::enabled(),503,'Local receipt verification is not configured. Do not send money.');
        else abort_unless(PolarSandbox::enabled(),503,'Polar sandbox checkout is not configured.');
        return DB::transaction(function () use ($user,$provider) {
            DB::table('users')->where('id',$user->id)->update(['name'=>DB::raw('name')]);
            self::operator($user->fresh());
            abort_if($provider === 'polar' && SoftwareSubscription::where('user_id',$user->id)->where('provider','telebirr')->where('status','active')->where('current_period_end','>',now())->exists(),409,'Your Local software period is still active. Switch after it ends to avoid overlapping payments.');
            $remote = SoftwareSubscription::where('user_id',$user->id)->where('provider','polar')->whereNotIn('status',['canceled','incomplete_expired'])->exists();
            abort_if($remote,409,'Manage the existing Polar subscription before starting another plan.');
            $pending = PaymentOrder::where('user_id',$user->id)->where('purpose','software_subscription')->where('status','unpaid')->first();
            if ($pending) {
                abort_unless($pending->provider === $provider,409,'An unpaid invoice already uses the other method. Contact the studio to reconcile it.');
                return $pending;
            }
            $until = SoftwareSubscription::where('user_id',$user->id)->where('provider','telebirr')->value('current_period_end');
            $previous = PaymentOrder::where('user_id',$user->id)->where('purpose','software_subscription')->where('status','!=','unpaid')->latest('id')->value('pid');
            return PaymentOrder::create([
                'user_id'=>$user->id,'booking_id'=>null,'purpose'=>'software_subscription','provider'=>$provider,
                'cycle_key'=> $until && \Carbon\CarbonImmutable::parse($until)->isFuture() ? 'renew:'.$until : ($previous ? 'after:'.$previous : 'start:'.now()->toDateString()),
                'amount_minor'=>(int) config($provider === 'telebirr' ? 'billing.software_etb_minor':'billing.software_usd_minor'),
                'currency'=>$provider === 'telebirr' ? 'ETB':'USD',
                'receiver_number'=>$provider === 'telebirr' ? config('payments.receiver_number'):null,
                'receiver_name'=>$provider === 'telebirr' ? config('payments.receiver_name'):null,
            ]);
        },5);
    }
    // Called only inside the atomic verified-receipt settlement transaction.
    public static function grantLocal(PaymentOrder $order): void
    {
        self::operator(User::findOrFail($order->user_id));
        $subscription = SoftwareSubscription::firstOrCreate(['user_id'=>$order->user_id,'provider'=>'telebirr']);
        $start = $subscription->current_period_end?->isFuture() ? $subscription->current_period_end->copy() : now();
        $end = $start->addMonthNoOverflow();
        $subscription->update(['status'=>'active','current_period_end'=>$end]);
        $order->update(['access_until'=>$end]);
    }
}
