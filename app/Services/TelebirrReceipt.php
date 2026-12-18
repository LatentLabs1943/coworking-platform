<?php
namespace App\Services;

use App\Models\PaymentOrder;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;

class TelebirrReceipt
{
    public static function enabled(): bool
    {
        return config('payments.telebirr_enabled') && config('payments.links_api_key')
            && preg_match('/^(?:0[79]\d{8}|251[79]\d{8})$/D', (string) config('payments.receiver_number'))
            && trim((string) config('payments.receiver_name')) !== '';
    }

    public static function minor(mixed $amount): ?int
    {
        if (!is_string($amount) && !is_int($amount) && !is_float($amount)) return null;
        $value = (string) $amount;
        if (!preg_match('/^(\d{1,9})(?:\.(\d{1,2}))?$/D', $value, $m)) return null;
        return ((int) $m[1]) * 100 + (int) str_pad($m[2] ?? '', 2, '0');
    }

    public function verify(PaymentOrder $order, string $reference): string
    {
        // Fixed origin/path: user input never becomes a URL or redirect target.
        // A new one-minute try may retry an earlier failed upstream lookup.
        $key = hash('sha256', $order->pid.'|'.$reference.'|'.intdiv(now()->timestamp, 60));
        try {
            $response = Http::acceptJson()->withHeaders([
                'x-api-key' => config('payments.links_api_key'), 'Idempotency-Key' => $key,
            ])->connectTimeout(3)->timeout(8)->withoutRedirecting()->post('https://links.et/api/verify', [
                'reference' => $reference, 'waitMs' => 5000,
                'expect' => ['receiverAccount' => $order->receiver_number, 'receiverName' => $order->receiver_name, 'amount' => $order->amount_minor / 100],
            ]);
        } catch (\Throwable) { return 'unavailable'; }
        if ($response->status() === 202) return 'pending';
        if ($response->status() !== 200) return 'unavailable';
        $body = $response->json();
        if (!is_array($body)) return 'unavailable';
        $receipt = $body['receipt'] ?? [];
        if (!is_array($receipt)) return 'review';
        if (($body['ok'] ?? null) !== true || ($body['providerKey'] ?? null) !== 'telebirr'
            || ($receipt['source'] ?? null) !== 'telebirr-html'
            || ($receipt['transactionStatus'] ?? null) !== 'Completed'
            || ($receipt['receiptNo'] ?? null) !== $reference
            || ($body['receiverCheck']['match'] ?? null) !== true
            || ($body['receiverCheck']['account'] ?? null) !== 'match'
            || ($body['receiverCheck']['name'] ?? null) !== 'match'
            || ($body['amountCheck']['match'] ?? null) !== true
            || ($body['amountCheck']['result'] ?? null) !== 'exact'
            || self::minor($body['amountCheck']['paid'] ?? null) !== $order->amount_minor
            || self::minor($body['amountCheck']['expected'] ?? null) !== $order->amount_minor) return 'review';
        // Provider name matching is fuzzy: require the complete normalized name too.
        $normalize = fn ($name) => is_string($name) ? preg_replace('/[^\pL\pN]+/u', '', mb_strtolower($name)) : null;
        if ($normalize($receipt['creditedPartyName'] ?? null) !== $normalize($order->receiver_name)) return 'review';
        $masked = $receipt['creditedPartyAccountNo'] ?? '';
        if (!is_string($masked) || strlen(preg_replace('/\D/', '', $masked)) < 4) return 'review';
        $settled = $receipt['settledAmount'] ?? '';
        if (!is_string($settled) || !preg_match('/^(\d{1,9}(?:\.\d{1,2})?) Birr$/D', $settled, $m)
            || self::minor($m[1]) !== $order->amount_minor) return 'review';
        $date = $receipt['paymentDate'] ?? null;
        if (!is_string($date)) return 'review';
        try { $at = CarbonImmutable::createFromFormat('!d-m-Y H:i:s', $date, AvailabilityService::ZONE); }
        catch (\Throwable) { return 'review'; }
        if (!$at || $at->format('d-m-Y H:i:s') !== $date || $at->lt($order->created_at->copy()->subMinutes(5))
            || $at->lt(now()->subDay()) || $at->gt(now()->addMinutes(2))) return 'review';
        return 'verified';
    }
}
