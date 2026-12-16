<?php
namespace App\Http\Controllers;
use App\Services\{PolarBillingEvents, PolarSandbox, PolarWebhookSignature};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PolarWebhookController extends Controller
{
    public function __invoke(Request $request, PolarBillingEvents $events)
    {
        $id = PolarWebhookSignature::verify($request); $raw = $request->getContent(); $hash = hash('sha256',$raw);
        $seen = DB::table('billing_webhook_receipts')->where('event_id',$id)->first();
        if ($seen) { abort_unless(hash_equals($seen->payload_hash,$hash),400,'Webhook identity collision.'); return response()->json(['received'=>true],202); }
        try { $body = json_decode($raw,true,32,JSON_THROW_ON_ERROR); } catch (\Throwable) { abort(400,'Invalid webhook payload.'); }
        $type = $body['type'] ?? null;
        abort_unless(is_string($type) && strlen($type) <= 64,400,'Invalid event type.');
        if (!in_array($type,['order.paid','order.refunded'],true) && !str_starts_with($type,'subscription.')) return response()->json(['received'=>true],202);
        abort_unless(PolarSandbox::uuid($body['data']['id'] ?? null),400,'Invalid provider object identity.');
        try { $events->apply($id,$type,$hash,$body['data']['id']); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { throw $error; }
        catch (\Throwable) { abort(503,'Sandbox billing processing is temporarily unavailable.'); }
        return response()->json(['received'=>true],202);
    }
}
