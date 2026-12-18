<?php
namespace App\Services;
use Illuminate\Http\Request;

class PolarWebhookSignature
{
    public static function verify(Request $request): string
    {
        abort_unless(PolarSandbox::enabled(),503,'Sandbox webhooks are not configured.');
        abort_if(strlen($request->getContent()) > 65536,413);
        $id = $request->header('webhook-id',''); $timestamp = $request->header('webhook-timestamp','');
        abort_unless(preg_match('/^[A-Za-z0-9_-]{1,128}$/D',$id) && preg_match('/^\d{10}$/D',$timestamp)
            && abs(now()->timestamp - (int) $timestamp) <= 300,403,'Invalid webhook signature.');
        abort_unless($request->header('webhook-api-version') === '2026-10',400,'Unsupported webhook API version.');
        $secret = (string) config('billing.polar_webhook_secret');
        $key = str_starts_with($secret,'whsec_') ? base64_decode(substr($secret,6),true) : false;
        abort_unless($key !== false && strlen($key) >= 32,503,'A fresh Standard Webhooks secret is required.');
        $expected = base64_encode(hash_hmac('sha256',$id.'.'.$timestamp.'.'.$request->getContent(),$key,true));
        foreach (explode(' ',$request->header('webhook-signature','')) as $candidate) {
            if (str_starts_with($candidate,'v1,') && hash_equals($expected,substr($candidate,3))) return $id;
        }
        abort(403,'Invalid webhook signature.');
    }
}
