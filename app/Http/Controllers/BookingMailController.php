<?php
namespace App\Http\Controllers;
use App\Models\BookingMail;
use App\Services\{Access, BookingMailDelivery};
use Illuminate\Http\Request;
class BookingMailController extends Controller
{
    public function index(Request $request)
    {
        abort_unless(Access::admin($request->user()), 403);
        $result = BookingMail::orderByDesc('id')->paginate(20);
        return response()->json(['enabled' => BookingMailDelivery::enabled(), 'data' => $result->getCollection()->map(fn ($item) => $this->present($item)),
            'current_page' => $result->currentPage(), 'last_page' => $result->lastPage()]);
    }
    public function retry(Request $request, string $pid, BookingMailDelivery $delivery)
    {
        abort_unless(Access::admin($request->user()), 403);
        $request->validate(['current_password' => 'required|current_password:web']);
        abort_unless(BookingMailDelivery::enabled(), 503, 'Configure the verified email sender first.');
        $item = BookingMail::where('pid', $pid)->firstOrFail(); $delivery->deliver($item->id);
        return response()->json($this->present($item->fresh()));
    }
    private function present(BookingMail $item): array
    {
        return $item->only(['pid', 'recipient', 'event', 'status', 'attempts', 'sent_at']) + ['reference' => $item->payload['booking_reference']];
    }
}
